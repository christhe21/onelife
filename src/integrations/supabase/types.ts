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
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      iq_attempts: {
        Row: {
          answered_at: string
          choice: number
          correct: boolean
          created_at: string
          id: string
          level: number
          points: number
          question_id: string
          section: string
          seen_at: string
          time_spent_ms: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answered_at?: string
          choice: number
          correct: boolean
          created_at?: string
          id?: string
          level: number
          points?: number
          question_id: string
          section: string
          seen_at: string
          time_spent_ms: number
          user_id: string
        }
        Update: {
          answered_at?: string
          choice?: number
          correct?: boolean
          created_at?: string
          id?: string
          level?: number
          points?: number
          question_id?: string
          section?: string
          seen_at?: string
          time_spent_ms?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "iq_attempts_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "iq_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      iq_generation_jobs: {
        Row: {
          created_at: string
          id: string
          level: number
          section: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          level: number
          section: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          level?: number
          section?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      iq_players: {
        Row: {
          country: string
          created_at: string
          display_name: string
          show_on_leaderboard: boolean
          total_points: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          country?: string
          created_at?: string
          display_name: string
          show_on_leaderboard?: boolean
          total_points?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          country?: string
          created_at?: string
          display_name?: string
          show_on_leaderboard?: boolean
          total_points?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      iq_progress: {
        Row: {
          consecutive_passes: number
          created_at: string
          id: string
          level: number
          points: number
          rounds_completed: number
          section: string
          total_answered: number
          total_correct: number
          total_time_ms: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consecutive_passes?: number
          created_at?: string
          id?: string
          level?: number
          points?: number
          rounds_completed?: number
          section: string
          total_answered?: number
          total_correct?: number
          total_time_ms?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          consecutive_passes?: number
          created_at?: string
          id?: string
          level?: number
          points?: number
          rounds_completed?: number
          section?: string
          total_answered?: number
          total_correct?: number
          total_time_ms?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      iq_question_reports: {
        Row: {
          created_at: string
          id: string
          question_id: string
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          question_id: string
          reason?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          question_id?: string
          reason?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "iq_question_reports_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "iq_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      iq_questions: {
        Row: {
          active: boolean
          bank_variant: number | null
          chain_id: string | null
          chain_step: number | null
          choices: NonNullable<Json>
          correct_index: number
          created_at: string
          difficulty: number
          explanation: string
          id: string
          level: number
          prompt: string
          reference: string | null
          report_count: number
          section: string
          source: string
          topic: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          bank_variant?: number | null
          chain_id?: string | null
          chain_step?: number | null
          choices: NonNullable<Json>
          correct_index: number
          created_at?: string
          difficulty?: number
          explanation: string
          id?: string
          level?: number
          prompt: string
          reference?: string | null
          report_count?: number
          section: string
          source?: string
          topic?: string | null
        }
        Update: {
          active?: boolean
          bank_variant?: number | null
          chain_id?: string | null
          chain_step?: number | null
          choices?: NonNullable<Json>
          correct_index?: number
          created_at?: string
          difficulty?: number
          explanation?: string
          id?: string
          level?: number
          prompt?: string
          reference?: string | null
          report_count?: number
          section?: string
          source?: string
          topic?: string | null
        }
        Relationships: []
      }
      iq_rounds: {
        Row: {
          answer_ids: string[]
          choice_offsets: NonNullable<Json>
          created_at: string
          finished_at: string | null
          id: string
          level: number
          question_ids: string[]
          section: string
          seen_at: string | null
          summary: Json | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer_ids?: string[]
          choice_offsets?: NonNullable<Json>
          created_at?: string
          finished_at?: string | null
          id?: string
          level: number
          question_ids: string[]
          section: string
          seen_at?: string | null
          summary?: Json | null
          user_id: string
        }
        Update: {
          answer_ids?: string[]
          choice_offsets?: NonNullable<Json>
          created_at?: string
          finished_at?: string | null
          id?: string
          level?: number
          question_ids?: string[]
          section?: string
          seen_at?: string | null
          summary?: Json | null
          user_id?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string | null
          created_at: string
          endpoint: string
          id: string
          last_seen_at: string
          p256dh: string | null
          platform: string
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth?: string | null
          created_at?: string
          endpoint: string
          id?: string
          last_seen_at?: string
          p256dh?: string | null
          platform: string
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string | null
          created_at?: string
          endpoint?: string
          id?: string
          last_seen_at?: string
          p256dh?: string | null
          platform?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      reminder_queue: {
        Row: {
          body: string
          created_at: string
          dedupe_key: string
          fire_at: string
          id: string
          sent_at: string | null
          title: string
          updated_at: string
          url: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          dedupe_key: string
          fire_at: string
          id?: string
          sent_at?: string | null
          title: string
          updated_at?: string
          url?: string | null
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          dedupe_key?: string
          fire_at?: string
          id?: string
          sent_at?: string | null
          title?: string
          updated_at?: string
          url?: string | null
          user_id?: string
        }
        Relationships: []
      }
      suggestions: {
        Row: {
          created_at: string
          emailed: boolean
          id: string
          source: string
          text: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emailed?: boolean
          id?: string
          source?: string
          text: string
          user_id: string
        }
        Update: {
          created_at?: string
          emailed?: boolean
          id?: string
          source?: string
          text?: string
          user_id?: string
        }
        Relationships: []
      }
      user_app_data: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      iq_checked_bank_question: {
        Args: { l: number; s: string; v: number }
        Returns: Json
      }
      iq_claim_generation: {
        Args: { p_level: number; p_section: string; p_user: string }
        Returns: boolean
      }
      iq_finish_round: {
        Args: { p_round: string; p_user: string }
        Returns: Json
      }
      iq_leaderboard: {
        Args: { p_period?: string; p_section?: string }
        Returns: {
          country: string
          display_name: string
          is_me: boolean
          points: number
          rank_position: number
        }[]
      }
      iq_mark_seen: {
        Args: { p_question: string; p_round: string; p_user: string }
        Returns: string
      }
      iq_report: {
        Args: { p_question: string; p_reason: string; p_user: string }
        Returns: boolean
      }
      iq_submit_answer: {
        Args: {
          p_active_ms: number
          p_choice: number
          p_question: string
          p_round: string
          p_user: string
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
