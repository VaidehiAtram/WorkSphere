import AppError from "../utils/AppError.js";

const validateRequest = (schema, property = "body") => (req, _res, next) => {
  const result = schema.safeParse(req[property]);

  if (!result.success) {
    return next(
      new AppError(400, "Request validation failed", "VALIDATION_ERROR", {
        issues: result.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message
        }))
      })
    );
  }

  if (property === "query") {
    req.validatedQuery = result.data;
  } else {
    req[property] = result.data;
  }
  return next();
};

export default validateRequest;
