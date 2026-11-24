// Generated from the live schema. Do not edit by hand.
//
// Regenerate after any migration:
//   npx supabase gen types typescript --project-id kbzaxftpjzwlmevxfmep > src/types/database.ts
// (or ask Claude, which can regenerate it over the Supabase connection)

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      ai_usage: {
        Row: {
          created_at: string
          feature: Database["public"]["Enums"]["ai_feature"]
          id: string
          model: string
          user_id: string
        }
        Insert: {
          created_at?: string
          feature: Database["public"]["Enums"]["ai_feature"]
          id?: string
          model: string
          user_id: string
        }
        Update: {
          created_at?: string
          feature?: Database["public"]["Enums"]["ai_feature"]
          id?: string
          model?: string
          user_id?: string
        }
        Relationships: []
      }
      assessments: {
        Row: {
          confidence: number | null
          confirmed: boolean
          course_id: string
          created_at: string
          due_at: string | null
          google_event_id: string | null
          grade_received: number | null
          has_due_time: boolean
          id: string
          name: string
          source_quote: string | null
          type: Database["public"]["Enums"]["assessment_type"]
          updated_at: string
          user_id: string
          weight_pct: number | null
        }
        Insert: {
          confidence?: number | null
          confirmed?: boolean
          course_id: string
          created_at?: string
          due_at?: string | null
          google_event_id?: string | null
          grade_received?: number | null
          has_due_time?: boolean
          id?: string
          name: string
          source_quote?: string | null
          type?: Database["public"]["Enums"]["assessment_type"]
          updated_at?: string
          user_id: string
          weight_pct?: number | null
        }
        Update: {
          confidence?: number | null
          confirmed?: boolean
          course_id?: string
          created_at?: string
          due_at?: string | null
          google_event_id?: string | null
          grade_received?: number | null
          has_due_time?: boolean
          id?: string
          name?: string
          source_quote?: string | null
          type?: Database["public"]["Enums"]["assessment_type"]
          updated_at?: string
          user_id?: string
          weight_pct?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "assessments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_tokens: {
        Row: {
          created_at: string
          token: string
          user_id: string
        }
        Insert: {
          created_at?: string
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      google_tokens: {
        Row: {
          access_expires_at: string | null
          access_token_enc: string | null
          calendar_id: string | null
          refresh_token_enc: string
          updated_at: string
          user_id: string
        }
        Insert: {
          access_expires_at?: string | null
          access_token_enc?: string | null
          calendar_id?: string | null
          refresh_token_enc: string
          updated_at?: string
          user_id: string
        }
        Update: {
          access_expires_at?: string | null
          access_token_enc?: string | null
          calendar_id?: string | null
          refresh_token_enc?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      courses: {
        Row: {
          course_code: string
          created_at: string
          id: string
          status: Database["public"]["Enums"]["course_status"]
          term: string
          title: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          course_code: string
          created_at?: string
          id?: string
          status?: Database["public"]["Enums"]["course_status"]
          term: string
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          course_code?: string
          created_at?: string
          id?: string
          status?: Database["public"]["Enums"]["course_status"]
          term?: string
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      parse_corrections: {
        Row: {
          after_json: Json | null
          before_json: Json | null
          created_at: string
          id: string
          model: string | null
          syllabus_id: string
          user_id: string
        }
        Insert: {
          after_json?: Json | null
          before_json?: Json | null
          created_at?: string
          id?: string
          model?: string | null
          syllabus_id: string
          user_id: string
        }
        Update: {
          after_json?: Json | null
          before_json?: Json | null
          created_at?: string
          id?: string
          model?: string | null
          syllabus_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "parse_corrections_syllabus_id_fkey"
            columns: ["syllabus_id"]
            isOneToOne: false
            referencedRelation: "syllabi"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          daily_ai_cap: number
          id: string
          program: string | null
          school: string | null
          term_sequence: string[]
          updated_at: string
        }
        Insert: {
          created_at?: string
          daily_ai_cap?: number
          id: string
          program?: string | null
          school?: string | null
          term_sequence?: string[]
          updated_at?: string
        }
        Update: {
          created_at?: string
          daily_ai_cap?: number
          id?: string
          program?: string | null
          school?: string | null
          term_sequence?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      shared_syllabi: {
        Row: {
          assessments_json: Json
          confirmed_by_count: number
          course_code: string
          created_at: string
          id: string
          school: string
          term: string
          updated_at: string
        }
        Insert: {
          assessments_json: Json
          confirmed_by_count?: number
          course_code: string
          created_at?: string
          id?: string
          school: string
          term: string
          updated_at?: string
        }
        Update: {
          assessments_json?: Json
          confirmed_by_count?: number
          course_code?: string
          created_at?: string
          id?: string
          school?: string
          term?: string
          updated_at?: string
        }
        Relationships: []
      }
      syllabi: {
        Row: {
          course_id: string | null
          created_at: string
          error_message: string | null
          file_path: string
          id: string
          model: string | null
          parse_status: Database["public"]["Enums"]["parse_status"]
          raw_ai_json: Json | null
          updated_at: string
          user_id: string
        }
        Insert: {
          course_id?: string | null
          created_at?: string
          error_message?: string | null
          file_path: string
          id?: string
          model?: string | null
          parse_status?: Database["public"]["Enums"]["parse_status"]
          raw_ai_json?: Json | null
          updated_at?: string
          user_id: string
        }
        Update: {
          course_id?: string | null
          created_at?: string
          error_message?: string | null
          file_path?: string
          id?: string
          model?: string | null
          parse_status?: Database["public"]["Enums"]["parse_status"]
          raw_ai_json?: Json | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "syllabi_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      usage_daily: {
        Row: {
          checks_used: number
          day: string
          user_id: string
        }
        Insert: {
          checks_used?: number
          day?: string
          user_id: string
        }
        Update: {
          checks_used?: number
          day?: string
          user_id?: string
        }
        Relationships: []
      }
      waitlist: {
        Row: {
          created_at: string
          email: string
          id: string
          source: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          source?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          source?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      consume_ai_check: {
        Args: { p_user_id: string; p_cap: number }
        Returns: number
      }
      refund_ai_check: {
        Args: { p_user_id: string }
        Returns: undefined
      }
    }
    Enums: {
      ai_feature: "syllabus_parse"
      assessment_type:
        | "exam"
        | "midterm"
        | "quiz"
        | "assignment"
        | "lab"
        | "project"
        | "participation"
        | "other"
      course_status: "planned" | "in_progress" | "completed"
      parse_status: "pending" | "parsed" | "failed" | "confirmed"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      ai_feature: ["syllabus_parse"],
      assessment_type: [
        "exam",
        "midterm",
        "quiz",
        "assignment",
        "lab",
        "project",
        "participation",
        "other",
      ],
      course_status: ["planned", "in_progress", "completed"],
      parse_status: ["pending", "parsed", "failed", "confirmed"],
    },
  },
} as const
