import { Request, Response, NextFunction } from "express";
import { ZodError, ZodObject, ZodRawShape, ZodTypeAny } from "zod";

type RequestSchema = ZodObject<{
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}>;

function isRequestContainer(
  data: unknown
): data is { body?: unknown; query?: unknown; params?: unknown } {
  return typeof data === "object" && data !== null;
}

export function validate(schema: RequestSchema | ZodTypeAny) {
  return (req: Request, res: Response, next: NextFunction) => {
    const hasRequestShape =
      schema instanceof ZodObject &&
      ("body" in (schema.shape as ZodRawShape) ||
        "query" in (schema.shape as ZodRawShape) ||
        "params" in (schema.shape as ZodRawShape));

    const target = hasRequestShape
      ? {
          body: req.body,
          query: req.query,
          params: req.params,
        }
      : req.body;

    const result = schema.safeParse(target);

    if (!result.success) {
      return res.status(400).json({
        message: "Validation failed",
        errors: formatZodErrors(result.error),
      });
    }

    if (hasRequestShape && isRequestContainer(result.data) && "body" in result.data) {
      if (result.data.body !== undefined) {
        req.body = result.data.body;
      }
    } else {
      req.body = result.data;
    }

    return next();
  };
}

function formatZodErrors(error: ZodError) {
  return error.issues.map((issue) => ({
    field: issue.path.join("."),
    message: issue.message,
  }));
}