export const exitCodes = {
  success: 0,
  failed: 1,
  usage: 2,
  authentication: 3,
  permission: 4,
  temporary: 5,
} as const;

const hints = {
  failed: 'Check the operation result and current project state before trying again.',
  usage: 'Use marcel schema with the command name to check its arguments.',
  authentication: 'Check MARCEL_TOKEN or sign in with marcel login. Verify the session with marcel whoami --json.',
  permission: 'Check the project and scopes with marcel whoami --json. Request only the missing permission from the owner.',
  temporary: 'Check the current state before retrying. Reuse the same request ID for deployments.',
};

function category(code: string): keyof typeof hints {
  if (['HTTP_401', 'EMPTY_TOKEN', 'LOGIN_REQUIRED', 'EXPIRED', 'SESSION_MISMATCH'].includes(code)) return 'authentication';
  if (['HTTP_403', 'DENIED', 'TOKEN_OVERRIDE'].includes(code)) return 'permission';
  if (['HTTP_408', 'HTTP_429', 'HTTP_502', 'HTTP_503', 'HTTP_504', 'TIMEOUT', 'WAIT_TIMEOUT',
    'CONNECTION_FAILED', 'STREAM_LOST'].includes(code)) return 'temporary';
  if (code.startsWith('INVALID_') && code !== 'INVALID_RESPONSE') return 'usage';
  if (['USAGE', 'HTTP_400', 'MISSING_VALUE', 'DUPLICATE_KEY', 'INPUT_TOO_LARGE'].includes(code)) return 'usage';
  return 'failed';
}

const recovery: Record<string, string> = {
  CONFIRMATION_REQUIRED: 'Review the dry run and obtain authorization before passing --yes.',
  NO_PAGEVIEW: 'Visit the site and use marcel analytics verify --wait.',
  DEPLOYMENT_FAILED: 'Inspect the build with marcel logs --build --deployment <id>.',
  DEPLOYMENT_CANCELED: 'Review the canceled deployment before scheduling another build.',
  RELEASE_SUPERSEDED: 'Read marcel production --json to identify the live revision.',
  UNLINKED: 'Pass --project <uuid> or run marcel link in the intended repository.',
  DIRTY_TREE: 'Review, commit and push the changes you intend to deploy.',
  STALE_REVISION: 'Check marcel production --json and review the new revision.',
  HTTP_409: 'Refresh the project state and review the conflicting operation before retrying.',
  HTTP_429: 'Wait one minute before retrying.',
  HTTP_404: 'Check the resource ID and the project selected with --project.',
  WAIT_TIMEOUT: 'Resume with marcel inspect <id> --wait. The build may still be running.',
};

export function failure(code: string, message: string) {
  const kind = category(code);
  return {
    code, message, exitCode: exitCodes[kind], retryable: kind === 'temporary',
    hint: recovery[code] ?? hints[kind],
  };
}
