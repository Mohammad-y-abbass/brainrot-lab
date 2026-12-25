import {
  type BatchResult,
  batchSchema,
  continueScriptSchema,
  createProjectSchema,
  createRenderSchema,
  generateScriptSchema,
  projectPatchSchema,
  rewriteLineSchema,
  translateSchema,
} from '@brainrot-lab/shared';
import type { FastifyInstance } from 'fastify';
import { mapLimit } from '../lib/concurrency';
import { errorMessage } from '../lib/errors';
import { parse } from '../lib/validate';
import { clientSignal, idOf, type RouteContext } from './context';

const BATCH_CONCURRENCY = 3;

export function projectRoutes(app: FastifyInstance, { services }: RouteContext): void {
  const { projects, renders, scripts } = services;

  app.get('/projects', () => projects.summaries(renders.latestByProject()));
  app.post('/projects', (request, reply) => {
    reply.code(201);
    return projects.create(parse(createProjectSchema, request.body));
  });
  app.get('/projects/:id', (request) => projects.get(idOf(request)));
  app.patch('/projects/:id', (request) =>
    projects.update(idOf(request), parse(projectPatchSchema, request.body)),
  );
  app.delete('/projects/:id', (request, reply) => {
    projects.remove(idOf(request));
    return reply.code(204).send();
  });
  app.post('/projects/:id/duplicate', (request, reply) => {
    reply.code(201);
    return projects.duplicate(idOf(request));
  });

  app.post('/projects/:id/lines/rewrite', (request, reply) =>
    scripts.rewriteLine(
      projects.get(idOf(request)),
      parse(rewriteLineSchema, request.body),
      clientSignal(reply),
    ),
  );
  app.post('/projects/:id/lines/continue', (request, reply) =>
    scripts.continueScript(
      projects.get(idOf(request)),
      parse(continueScriptSchema, request.body),
      clientSignal(reply),
    ),
  );
  app.post('/projects/:id/translate', async (request, reply) => {
    const { language } = parse(translateSchema, request.body);
    const project = projects.get(idOf(request));
    const translated = await scripts.translate(project, language, clientSignal(reply));
    reply.code(201);
    return projects.duplicate(project.id, {
      ...translated,
      brief: { ...project.brief, language },
      publishKit: null,
    });
  });
  app.post('/projects/:id/publish-kit', async (request, reply) => {
    const id = idOf(request);
    const publishKit = await scripts.publishKit(projects.get(id), clientSignal(reply));
    projects.update(id, { publishKit });
    return publishKit;
  });
  app.post('/projects/:id/renders', (request, reply) => {
    const { quality } = parse(createRenderSchema, request.body);
    reply.code(201);
    return renders.create(projects.get(idOf(request)), quality);
  });

  app.post('/scripts/generate', (request, reply) =>
    scripts.generate(parse(generateScriptSchema, request.body), clientSignal(reply)),
  );

  app.post('/batch', async (request, reply): Promise<BatchResult> => {
    const batch = parse(batchSchema, request.body);
    const signal = clientSignal(reply);
    // Fail once, up front, rather than twenty times when nothing is set up.
    services.providers.llm();
    const items = await mapLimit(batch.ideas, BATCH_CONCURRENCY, async (idea) => {
      let projectId: string | null = null;
      try {
        const brief = { ...batch.brief, idea };
        const script = await scripts.generate({ brief, cast: batch.cast }, signal);
        const project = projects.create({ ...script, brief });
        projectId = project.id;
        const renderId = batch.render ? renders.create(project, batch.quality).id : null;
        return { idea, projectId, renderId, error: null };
      } catch (error) {
        return { idea, projectId, renderId: null, error: errorMessage(error) };
      }
    });
    return { items };
  });
}
