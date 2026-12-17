import { changeDomain } from '../controllers/domain.controller';
import { configureBuild, rebuild } from '../controllers/build.controller';
import { cdnMetrics, runtime, runtimeDetails, runtimeEvents } from '../controllers/runtime.controller';
import { Hono } from 'hono';
import { deploymentStream } from '../controllers/deployment-stream.controller';
import { cancelDeployment, createDeployment, deploymentDetails, updateProduction } from '../controllers/deployment.controller';
import { archive, createProject, deleteProject, history, listProjects, projectDetails, projectDomains, updateProject } from '../controllers/project.controller';
import { projectBodyLimit, projectErrorHandler, validateMutation, validateProjectId } from '../middleware/project';
import { requireSession, type SessionEnv } from '../middleware/session';

export const projectRoutes = new Hono<SessionEnv>();

projectRoutes.use('*', requireSession('Sign in required.'), validateMutation);
projectRoutes.use('/:id/*', validateProjectId);
projectRoutes.use('*', projectBodyLimit);
projectRoutes.onError(projectErrorHandler);

projectRoutes.get('/', listProjects);
projectRoutes.get('/:id', projectDetails);
projectRoutes.get('/:id/runtime', runtime);
projectRoutes.get('/:id/runtime/events', runtimeEvents);
projectRoutes.get('/:id/runtime/cdn', cdnMetrics);
projectRoutes.get('/:id/runtime/:request', runtimeDetails);
projectRoutes.get('/:id/domains', projectDomains);
projectRoutes.post('/:id/domains', changeDomain);
projectRoutes.get('/:id/history', history);
projectRoutes.post('/:id/build-settings', configureBuild);
projectRoutes.post('/:id/redeploy', rebuild);
projectRoutes.post('/:id/production', updateProduction);
projectRoutes.post('/:id/deployments', createDeployment);
projectRoutes.post('/:id/deployments/:deploymentId/cancel', cancelDeployment);
projectRoutes.get('/:id/deployments/:deploymentId', deploymentDetails);
projectRoutes.get('/:id/deployments/:deploymentId/events', c => deploymentStream(c, true));
projectRoutes.get('/:id/archive', archive);
projectRoutes.post('/', createProject);
projectRoutes.put('/:id', updateProject);
projectRoutes.delete('/:id', deleteProject);
