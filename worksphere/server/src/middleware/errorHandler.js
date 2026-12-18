const errorHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const status = Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) {
    console.error(error);
  }

  const response = {
    success: false,
    error: {
      code: error.code || "INTERNAL_SERVER_ERROR",
      message: status >= 500 ? "An unexpected error occurred" : error.message
    }
  };

  if (error.details) {
    response.error.details = error.details;
  }

  if (error.name === "ValidationError") {
    response.error.code = "VALIDATION_ERROR";
    response.error.message = "Request validation failed";
    res.status(400).json(response);
    return;
  }

  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    response.error.code = "INVALID_JSON";
    response.error.message = "Request body contains invalid JSON";
    res.status(400).json(response);
    return;
  }

  res.status(status).json(response);
};

export default errorHandler;
