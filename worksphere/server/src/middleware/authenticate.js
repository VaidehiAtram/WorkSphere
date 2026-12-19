import jwt from "jsonwebtoken";
import AppError from "../utils/AppError.js";

const authenticate = (authService, config) => async (req, _res, next) => {
  const token = req.cookies?.[config.cookieName];

  if (!token) {
    return next(new AppError(401, "Authentication required", "AUTHENTICATION_REQUIRED"));
  }

  let claims;
  try {
    claims = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] });
  } catch {
    return next(new AppError(401, "Authentication required", "AUTHENTICATION_REQUIRED"));
  }

  const user = await authService.getActiveUser(claims.sub);
  req.user = user;
  return next();
};

export default authenticate;
