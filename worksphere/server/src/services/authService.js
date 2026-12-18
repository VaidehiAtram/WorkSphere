import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import AppError from "../utils/AppError.js";

const BCRYPT_ROUNDS = 12;
const DUMMY_PASSWORD_HASH = bcrypt.hash("not-a-real-password", BCRYPT_ROUNDS);

export const toSafeUser = (user) => ({
  id: String(user._id ?? user.id),
  name: user.name,
  email: user.email,
  role: user.role
});

export const createAuthService = (UserModel, config) => ({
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
      const user = await UserModel.create({
        name: input.name,
        email: input.email,
        passwordHash,
        role: input.role,
        createdBy
      });

      return toSafeUser(user);
    } catch (error) {
      if (error?.code === 11000) {
        throw new AppError(409, "A user with this email already exists", "EMAIL_ALREADY_EXISTS");
      }

      throw error;
    }
  }
});
