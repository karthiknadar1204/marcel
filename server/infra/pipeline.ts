import type { BuildStack } from '../src/integrations/aws/build-stack';

type Pipeline = {
  stack: string; build: BuildStack; cluster: string; execution: string; githubQueue: string;
  hosting: string; siteRole: string; codeKey: string; githubClient: string;
};
type Statement = { Effect: 'Allow'; Action: string[]; Resource: unknown; Condition?: object };

const ref = (name: string) => ({ Ref: name });
const arn = (name: string) => ({ 'Fn::GetAtt': [name, 'Arn'] });
const allow = (Resource: unknown, ...Action: string[]): Statement => ({ Effect: 'Allow', Resource, Action });
const passRole = (Resource: string, service: string): Statement => ({
  ...allow(Resource, 'iam:PassRole'), Condition: { StringEquals: { 'iam:PassedToService': service + '.amazonaws.com' } },
});

export function pipeline(input: Pipeline) {
  const { build, stack, cluster, hosting, siteRole, execution, codeKey, githubClient, githubQueue } = input;
  const [, partition, , region, account] = cluster.split(':');
  const resource = (service: string, name: string) => ['arn', partition, service, region, account, name].join(':');
  const bucket = 'arn:' + partition + ':s3:::' + build.Bucket;
  const tasks = cluster.replace(':cluster/', ':task/') + '/';
  const sites = resource('lambda', 'function:marcel-site-*');
  const logGroup = resource('logs', 'log-group:' + build.LogGroup);
  const logName = '/marcel/' + stack;
  const parameter = resource('ssm', 'parameter/' + stack + '/');
  const params = (...keys: string[]) => allow(['DATABASE_URL', ...keys].map(key => parameter + key), 'ssm:GetParameters');
  const receive = (queue: unknown) => allow(queue, 'sqs:ReceiveMessage', 'sqs:DeleteMessage', 'sqs:GetQueueAttributes');
  const send = allow(arn('Deployments'), 'sqs:SendMessage');
  const readLogs = allow(logGroup + ':log-stream:build/builder/*', 'logs:GetLogEvents');
  const storage = allow([bucket + '/inputs/*', bucket + '/outputs/*'], 's3:GetObject', 's3:PutObject', 's3:DeleteObject');
  const resources: Record<string, unknown> = {
    Failures: { Type: 'AWS::SQS::Queue', Properties: { SqsManagedSseEnabled: true, MessageRetentionPeriod: 1209600 } },
    Deployments: { Type: 'AWS::SQS::Queue', Properties: {
      SqsManagedSseEnabled: true, VisibilityTimeout: 1080,
      RedrivePolicy: { deadLetterTargetArn: arn('Failures'), maxReceiveCount: 5 },
    } },
    PipelineLogs: { Type: 'AWS::Logs::LogGroup', Properties: { LogGroupName: logName, RetentionInDays: 7 } },
  };

  function worker(name: string, seconds: number, memory: number, statement: Statement[]) {
    const role = name + 'Role';
    resources[role] = { Type: 'AWS::IAM::Role', Properties: {
      AssumeRolePolicyDocument: { Version: '2012-10-17', Statement: [{
        Effect: 'Allow', Principal: { Service: 'lambda.amazonaws.com' }, Action: 'sts:AssumeRole',
      }] },
      Policies: [{ PolicyName: name, PolicyDocument: { Version: '2012-10-17', Statement: [
        allow(resource('logs', 'log-group:' + logName + ':*'), 'logs:CreateLogStream', 'logs:PutLogEvents'),
        allow(arn('Failures'), 'sqs:SendMessage'), ...statement,
      ] } }],
    } };
    resources[name] = { Type: 'AWS::Lambda::Function', Properties: {
      FunctionName: stack + '-' + name.toLowerCase(), Role: arn(role), Runtime: 'nodejs22.x', Architectures: ['arm64'],
      Handler: 'src/workers/cloud.handler', Code: { S3Bucket: build.Bucket, S3Key: codeKey },
      Timeout: seconds, MemorySize: memory, EphemeralStorage: { Size: memory >= 1024 ? 2048 : 512 },
      LoggingConfig: { LogGroup: ref('PipelineLogs') }, DeadLetterConfig: { TargetArn: arn('Failures') },
      Environment: { Variables: {
        MARCEL_FUNCTION: name.toLowerCase(), MARCEL_PARAMETERS: '/' + stack + '/', MARCEL_SOURCE_DIR: '/tmp/sources',
        MARCEL_BUILD: JSON.stringify(build), MARCEL_TASK_PREFIX: tasks, MARCEL_HOSTING_STACK: hosting,
        MARCEL_DEPLOYMENT_QUEUE_URL: ref('Deployments'), GITHUB_CLIENT_ID: githubClient,
      } },
    } };
  }

  worker('Github', 110, 512, [
    params('GITHUB_APP_PRIVATE_KEY'), receive(githubQueue), send,
    allow(sites, 'lambda:DeleteAlias', 'lambda:DeleteFunctionUrlConfig'),
  ]);
  worker('Start', 180, 2048, [
    params('GITHUB_APP_PRIVATE_KEY', 'PROJECT_ENCRYPTION_KEY'), receive(arn('Deployments')),
    allow([bucket + '/inputs/*', bucket + '/outputs/cache/*'], 's3:GetObject', 's3:PutObject'), passRole(execution, 'ecs-tasks'),
    { ...allow(build.TaskDefinition, 'ecs:RunTask'), Condition: { ArnEquals: { 'ecs:cluster': cluster } } },
    allow(tasks + '*', 'ecs:StopTask'),
  ]);
  worker('Runtime', 45, 512, [params()]);
  worker('Logs', 45, 512, [params(), readLogs]);
  worker('Publish', 850, 2048, [
    params('GITHUB_APP_PRIVATE_KEY', 'PROJECT_ENCRYPTION_KEY'), send, readLogs, storage,
    allow(tasks + '*', 'ecs:DescribeTasks', 'ecs:StopTask'), passRole(siteRole, 'lambda'),
    allow(resource('cloudformation', 'stack/' + hosting + '/*'), 'cloudformation:DescribeStacks'),
    allow(sites, 'lambda:CreateFunction', 'lambda:GetFunctionConfiguration', 'lambda:UpdateFunctionCode',
      'lambda:UpdateFunctionConfiguration', 'lambda:PublishVersion', 'lambda:CreateAlias', 'lambda:UpdateAlias',
      'lambda:DeleteAlias', 'lambda:GetFunctionUrlConfig', 'lambda:CreateFunctionUrlConfig',
      'lambda:DeleteFunctionUrlConfig', 'lambda:AddPermission'),
    allow('*', 'cloudfront:ListDistributions', 'cloudfront:CreateDistribution'),
  ]);
  for (const [name, queue] of [['Github', githubQueue], ['Start', arn('Deployments')]] as const) {
    resources[name + 'Mapping'] = { Type: 'AWS::Lambda::EventSourceMapping', Properties: {
      FunctionName: ref(name), EventSourceArn: queue, BatchSize: 1, ScalingConfig: { MaximumConcurrency: 2 },
    } };
  }
  const runtimeGroup = '/marcel/' + hosting;
  resources.RuntimePermission = { Type: 'AWS::Lambda::Permission', Properties: {
    Action: 'lambda:InvokeFunction', Principal: 'logs.amazonaws.com', FunctionName: ref('Runtime'),
    SourceArn: resource('logs', 'log-group:' + runtimeGroup + ':*'), SourceAccount: account,
  } };
  resources.RuntimeEvents = { Type: 'AWS::Logs::SubscriptionFilter', DependsOn: 'RuntimePermission', Properties: {
    DestinationArn: arn('Runtime'), LogGroupName: runtimeGroup, FilterPattern: '',
  } };
  resources.LogPermission = { Type: 'AWS::Lambda::Permission', Properties: {
    Action: 'lambda:InvokeFunction', Principal: 'logs.amazonaws.com', FunctionName: ref('Logs'),
    SourceArn: logGroup + ':*', SourceAccount: account,
  } };
  resources.BuildLogs = { Type: 'AWS::Logs::SubscriptionFilter', DependsOn: 'LogPermission', Properties: {
    DestinationArn: arn('Logs'), LogGroupName: build.LogGroup, FilterPattern: '',
  } };
  function rule(name: string, match: object, data: object) {
    resources[name] = { Type: 'AWS::Events::Rule', Properties: {
      ...match, State: 'ENABLED', Targets: [{ Id: 'Publisher', Arn: arn('Publish'), ...data }],
    } };
    resources[name + 'Permission'] = { Type: 'AWS::Lambda::Permission', Properties: {
      FunctionName: ref('Publish'), Principal: 'events.amazonaws.com', Action: 'lambda:InvokeFunction', SourceArn: arn(name),
    } };
  }
  rule('BuildStopped', { EventPattern: {
    source: ['aws.ecs'], 'detail-type': ['ECS Task State Change'],
    detail: { clusterArn: [cluster], lastStatus: ['STOPPED'] },
  } }, { InputTransformer: { InputPathsMap: { task: '$.detail.taskArn' }, InputTemplate: '{"task":<task>}' } });
  rule('ReleaseMonitor', { ScheduleExpression: 'rate(1 minute)' }, { Input: '{"monitor":true}' });
  rule('Recovery', { ScheduleExpression: 'rate(10 minutes)' }, { Input: '{"recover":true}' });
  return { Resources: resources, Outputs: { QueueUrl: { Value: ref('Deployments') }, Failed: { Value: ref('Failures') } } };
}
