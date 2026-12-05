"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseConfig } from "@/content/site";

let client: SupabaseClient | null = null;
export function sb(): SupabaseClient {
  if (!client) client = createClient(supabaseConfig.url, supabaseConfig.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "implicit" } });
  return client;
}

export type Role = "super_admin" | "admin" | "user";
export type Profile = { id: string; email: string; full_name: string | null; phone: string | null; role: Role };

export async function myProfile(): Promise<Profile | null> {
  const { data: { session } } = await sb().auth.getSession();
  if (!session) return null;
  const { data } = await sb().from("profiles").select("id,email,full_name,phone,role").eq("id", session.user.id).maybeSingle();
  return (data as Profile) || { id: session.user.id, email: session.user.email || "", full_name: null, phone: null, role: "user" };
}

export const isAdminRole = (r?: Role) => r === "admin" || r === "super_admin";
