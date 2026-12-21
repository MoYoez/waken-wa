import { jsonContent, response } from '@/lib/openapi/helpers'

const status = { type: 'string', enum: ['pending', 'approved', 'denied', 'expired', 'exchanged', 'invalid'] }

export function buildReporterOauthPaths() {
  return {
    '/api/reporter/oauth/authorize': {
      post: {
        tags: ['Device'],
        summary: 'Start a reporter authorization',
        description:
          'Called by waken-wa-reporter. Returns a secret requestCode for polling and an authorizeUrl for the browser, where a signed-in admin compares the userCode and approves. Rate limited per IP.',
        requestBody: {
          required: true,
          content: jsonContent({
            type: 'object',
            required: ['deviceName', 'generatedHashKey'],
            properties: {
              deviceName: { type: 'string', maxLength: 64 },
              generatedHashKey: { type: 'string', minLength: 8, maxLength: 128 },
              deviceType: { type: 'string', enum: ['desktop', 'mobile', 'tablet'] },
              clientName: { type: 'string', maxLength: 64 },
            },
          }),
        },
        responses: {
          '201': response('Authorization started.', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  requestCode: { type: 'string', description: 'Secret; keep it in the reporter and send it only to the exchange endpoint.' },
                  userCode: { type: 'string', example: 'M8SS-287A' },
                  authorizeUrl: { type: 'string', format: 'uri' },
                  expiresAt: { type: 'string', format: 'date-time' },
                  interval: { type: 'integer', description: 'Seconds between exchange polls.' },
                },
              },
            },
          }),
          '400': response('Invalid device name or identity.', { $ref: '#/components/schemas/ErrorEnvelope' }),
        },
      },
    },
    '/api/reporter/oauth/exchange': {
      post: {
        tags: ['Device'],
        summary: 'Poll a reporter authorization',
        description:
          'Returns 202 while pending. The first call after approval creates a dedicated API token, binds the device (creating it when new) and returns the key once; later calls return 409. Denied requests return 403 and expired ones 410.',
        requestBody: {
          required: true,
          content: jsonContent({ type: 'object', required: ['requestCode'], properties: { requestCode: { type: 'string' } } }),
        },
        responses: {
          '200': response('Approved; the API key is returned only in this response.', {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  status,
                  apiKey: { type: 'string' },
                  endpoint: { type: 'string', format: 'uri' },
                  deviceId: { type: 'integer' },
                  deviceName: { type: 'string' },
                  generatedHashKey: { type: 'string' },
                },
              },
            },
          }),
          '202': response('Waiting for approval.', { type: 'object', properties: { success: { type: 'boolean' }, data: { type: 'object', properties: { status } } } }),
          '403': response('Denied.', { type: 'object' }),
          '404': response('Unknown request code.', { type: 'object' }),
          '409': response('Already exchanged.', { type: 'object' }),
          '410': response('Expired.', { type: 'object' }),
        },
      },
    },
  }
}
