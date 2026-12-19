import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import AppError from "../utils/AppError.js";
import withTransaction from "./withTransaction.js";

const BCRYPT_ROUNDS = 12;
const DUMMY_PASSWORD_HASH = bcrypt.hash("not-a-real-password", BCRYPT_ROUNDS);

export const toSafeUser = (user) => ({
  id: String(user._id ?? user.id),
  name: user.name,
  email: user.email,
  role: user.role
});

export const createAuthService = (UserModel, config, DepartmentModel) => ({
  async login({ email, password }) {
    const query = UserModel.findOne({ email, isActive: true });
    const user = await query.select("+passwordHash");
    const hash = user?.passwordHash ?? (await DUMMY_PASSWORD_HASH);
    const passwordMatches = await bcrypt.compare(password, hash);

    if (!user || !passwordMatches) {
      throw new AppError(401, "Invalid email or password", "INVALID_CREDENTIALS");
    }

    const token = jwt.sign({ sub: String(user._id ?? user.id) }, config.jwtSecret, {
      expiresIn: config.jwtExpiresIn
    });

    return { token, user: toSafeUser(user) };
  },

  async getActiveUser(userId) {
    const user = await UserModel.findById(userId);

    if (!user || !user.isActive) {
      throw new AppError(401, "Authentication required", "AUTHENTICATION_REQUIRED");
    }

    return user;
  },

  async createUser(input, createdBy) {
    const existing = await UserModel.findOne({ email: input.email });

    if (existing) {
      throw new AppError(409, "A user with this email already exists", "EMAIL_ALREADY_EXISTS");
    }

    try {
      const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
      const newUser = {
        name: input.name,
        email: input.email,
        passwordHash,
        role: input.role,
        ...(input.departmentId ? { departmentId: input.departmentId } : {}),
        createdBy
      };
      let user;

      if (input.departmentId) {
        user = await withTransaction(UserModel, async (session) => {
          const department = await DepartmentModel.findById(input.departmentId)
            .select("isActive")
            .session(session);
          if (!department || !department.isActive) {
            throw new AppError(400, "Department must exist and be active", "INVALID_DEPARTMENT");
          }
          const result = await DepartmentModel.updateOne(
            { _id: input.departmentId, isActive: true },
            { $inc: { organizationVersion: 1 } },
            { session }
          );
          if (result.matchedCount !== 1) {
            throw new AppError(409, "Department changed; retry the request", "ORGANIZATION_CONFLICT");
          }
          const [createdUser] = await UserModel.create([newUser], { session });
          return createdUser;
        });
      } else {
        user = await UserModel.create(newUser);
      }

      return toSafeUser(user);
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (error?.code === 11000) {
        throw new AppError(409, "A user with this email already exists", "EMAIL_ALREADY_EXISTS");
      }

      throw error;
    }
  }
});
