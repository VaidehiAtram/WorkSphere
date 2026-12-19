import {
  getAuthCookieOptions,
  getClearAuthCookieOptions
} from "../config/auth.js";
import { toSafeUser } from "../services/authService.js";

const createAuthController = (authService, config) => ({
  login: async (req, res) => {
    const { token, user } = await authService.login(req.body);

    res.cookie(config.cookieName, token, getAuthCookieOptions(config));
    res.status(200).json({ success: true, data: { user } });
  },

  logout: (_req, res) => {
    res.clearCookie(config.cookieName, getClearAuthCookieOptions(config));
    res.status(200).json({ success: true, data: { message: "Logged out" } });
  },

  me: (req, res) => {
    res.status(200).json({
      success: true,
      data: { user: toSafeUser(req.user) }
    });
  }
});

export default createAuthController;
