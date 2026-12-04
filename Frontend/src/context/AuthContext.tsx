import React, { useEffect, useState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { AUTH_SESSION_EXPIRED_EVENT, apiClient } from "../api/client";
import type { LoginRequest, TokenResponse, UserResponse } from "../types/api";
import { AuthContext } from "./useAuth";

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<UserResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() =>
    Boolean(localStorage.getItem("access_token")),
  );

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    try {
      const { data } = await apiClient.get<UserResponse>("/auth/me");
      setUser(data);
    } catch {
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      queryClient.clear();
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, [queryClient]);

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      return;
    }
    let active = true;
    apiClient
      .get<UserResponse>("/auth/me")
      .then(({ data }) => {
        if (active) setUser(data);
      })
      .catch(() => {
        if (active) {
          localStorage.removeItem("access_token");
          localStorage.removeItem("refresh_token");
          queryClient.clear();
          setUser(null);
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [queryClient]);

  useEffect(() => {
    const onSessionExpired = () => {
      queryClient.clear();
      setUser(null);
      setIsLoading(false);
    };
    window.addEventListener(AUTH_SESSION_EXPIRED_EVENT, onSessionExpired);
    return () => {
      window.removeEventListener(AUTH_SESSION_EXPIRED_EVENT, onSessionExpired);
    };
  }, [queryClient]);

  const login = async (credentials: LoginRequest): Promise<UserResponse> => {
    const formBody = new URLSearchParams();
    formBody.append("username", credentials.username.trim());
    formBody.append("password", credentials.password);

    const { data } = await apiClient.post<TokenResponse>(
      "/auth/login",
      formBody,
      {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
      },
    );
    localStorage.setItem("access_token", data.access_token);
    localStorage.setItem("refresh_token", data.refresh_token);

    queryClient.clear();
    const meRes = await apiClient.get<UserResponse>("/auth/me");
    setUser(meRes.data);
    toast.success(`Signed in as ${meRes.data.first_name}`);
    return meRes.data;
  };

  const logout = async () => {
    const refreshToken = localStorage.getItem("refresh_token");
    try {
      await apiClient.post("/auth/logout", {
        refresh_token: refreshToken || null,
      });
    } catch {
      // Clear local session even if refresh token already expired
    } finally {
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      queryClient.clear();
      setUser(null);
      toast.success("Signed out");
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        isAdmin: user?.role === "admin",
        login,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
