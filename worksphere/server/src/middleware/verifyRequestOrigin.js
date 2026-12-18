import AppError from "../utils/AppError.js";

const verifyRequestOrigin = (clientOrigin) => (req, _res, next) => {
  const originHeader = req.get("origin");
  const refererHeader = req.get("referer");
  const source = originHeader || refererHeader;

  if (!source) {
    return next(new AppError(403, "Request origin could not be verified", "INVALID_REQUEST_ORIGIN"));
  }

  try {
    if (new URL(source).origin !== clientOrigin) {
      return next(new AppError(403, "Request origin is not allowed", "INVALID_REQUEST_ORIGIN"));
    }
  } catch {
    return next(new AppError(403, "Request origin is not allowed", "INVALID_REQUEST_ORIGIN"));
  }

  return next();
};

export default verifyRequestOrigin;
