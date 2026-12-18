import AppError from "../utils/AppError.js";

const isTransactionUnavailable = (error) =>
  error?.code === 20 ||
  /transaction numbers are only allowed|transactions are not supported|replica set/i.test(
    error?.message ?? ""
  );

const withTransaction = async (Model, operation) => {
  if (!Model.db || typeof Model.db.startSession !== "function") {
    throw new AppError(
      503,
      "This operation requires MongoDB transaction support",
      "TRANSACTION_REQUIRED"
    );
  }

  const session = await Model.db.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await operation(session);
    });
    return result;
  } catch (error) {
    if (isTransactionUnavailable(error)) {
      throw new AppError(
        503,
        "This operation requires MongoDB transaction support",
        "TRANSACTION_REQUIRED"
      );
    }
    throw error;
  } finally {
    await session.endSession();
  }
};

export default withTransaction;
