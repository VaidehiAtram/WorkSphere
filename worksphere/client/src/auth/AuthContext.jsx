import {
  useCallback,
  useEffect,
  useMemo,
  useState
} from "react";
import { authApi } from "./authApi.js";
import { AuthContext } from "./authContextObject.js";

const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading");
  const [sessionError, setSessionError] = useState("");

  const loadSession = useCallback(async () => {
    try {
      const { user: currentUser } = await authApi.me();
      setUser(currentUser);
      setStatus("authenticated");
      return currentUser;
    } catch (error) {
      setUser(null);
      if (error.status === 401) {
        setStatus("anonymous");
      } else {
        setSessionError(error.message);
        setStatus("error");
      }
      return null;
    }
  }, []);

  const refreshUser = useCallback(async () => {
    setStatus("loading");
    setSessionError("");
    return loadSession();
  }, [loadSession]);

  useEffect(() => {
    let active = true;

    authApi.me().then(({ user: currentUser }) => {
      if (active) {
        setUser(currentUser);
        setStatus("authenticated");
      }
    }).catch((error) => {
      if (active) {
        setUser(null);
        if (error.status === 401) {
          setStatus("anonymous");
        } else {
          setSessionError(error.message);
          setStatus("error");
        }
      }
    });

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const { user: currentUser } = await authApi.login(credentials);
    setUser(currentUser);
    setStatus("authenticated");
    setSessionError("");
    return currentUser;
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    setUser(null);
    setStatus("anonymous");
    setSessionError("");
  }, []);

  const value = useMemo(
    () => ({ user, status, sessionError, login, logout, refreshUser }),
    [user, status, sessionError, login, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export default AuthProvider;
