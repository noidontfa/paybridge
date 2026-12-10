import { z } from 'zod';

/**
 * A tool, in four parts (Bài 2): name, description and input are what the
 * model reads; run is code the model never sees. Rules a model could get
 * wrong (scope, status checks, definitions, paging) belong in run.
 */
export interface ToolSpec<Ctx, S extends z.ZodType = z.ZodType> {
  name: string;
  description: string;
  input: S;
  run(input: z.output<S>, ctx: Ctx): ToolOutput | Promise<ToolOutput>;
}

export interface ToolOutput {
  /** What the model reads back (JSON). */
  content: unknown;
  isError?: boolean;
  /** Set only by propose_* tools, after their checks in code passed. Never a write. */
  proposal?: { action: string; target: string };
}

export const defineTool = <Ctx, S extends z.ZodType>(spec: ToolSpec<Ctx, S>) => spec as unknown as ToolSpec<Ctx>;
