import React, { createContext, useContext, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import api from "../api/client";

const AuthContext = createContext(null);

const USER_KEY = "@auth_user";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadSession = async () => {
      try {
        const [savedToken, savedUser] = await Promise.all([
          AsyncStorage.getItem("token"),
          AsyncStorage.getItem(USER_KEY),
        ]);
        if (savedToken) {
          setToken(savedToken);
        }
        if (savedUser) {
          setUser(JSON.parse(savedUser));
        }
      } catch (error) {
        console.error("Gagal memuat sesi login:", error);
      } finally {
        setLoading(false);
      }
    };

    loadSession();
  }, []);

  const login = async (email, password) => {
    const response = await api.post("/auth/login", { email, password });
    const payload = response.data?.data ?? response.data;
    const receivedToken = payload?.token ?? response.data?.token;
    const receivedUser = payload?.user ?? response.data?.user ?? null;

    if (!receivedToken) {
      throw new Error("Token login tidak ditemukan dari respons server");
    }

    await AsyncStorage.setItem("token", receivedToken);
    if (receivedUser) {
      await AsyncStorage.setItem(USER_KEY, JSON.stringify(receivedUser));
    }

    setToken(receivedToken);
    setUser(receivedUser);
    return payload;
  };

  const register = async (name, email, password, phone) => {
    const response = await api.post("/auth/register", {
      name,
      email,
      password,
      phone,
    });
    return response.data;
  };

  const logout = async () => {
    try {
      await AsyncStorage.multiRemove(["token", USER_KEY]);
    } finally {
      setToken(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(token),
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth harus digunakan di dalam AuthProvider");
  }
  return context;
}