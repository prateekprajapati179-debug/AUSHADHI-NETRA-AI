import type { IncomingMessage, ServerResponse } from 'http';
import { handleVercelApiRequest } from '../server/vercelHandler.js';

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return handleVercelApiRequest(req, res);
}
