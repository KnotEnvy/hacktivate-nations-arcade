export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          username: string;
          avatar: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          username: string;
          avatar?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          username?: string;
          avatar?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      player_state: {
        Row: {
          user_id: string;
          level: number;
          experience: number;
          total_play_time: number;
          games_played: number;
          last_active_at: string | null;
          unlocked_tiers: number[];
          unlocked_games: string[];
          stats: Json;
          settings: Json;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          level?: number;
          experience?: number;
          total_play_time?: number;
          games_played?: number;
          last_active_at?: string | null;
          unlocked_tiers?: number[];
          unlocked_games?: string[];
          stats?: Json;
          settings?: Json;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          level?: number;
          experience?: number;
          total_play_time?: number;
          games_played?: number;
          last_active_at?: string | null;
          unlocked_tiers?: number[];
          unlocked_games?: string[];
          stats?: Json;
          settings?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      wallets: {
        Row: {
          user_id: string;
          balance: number;
          lifetime_earned: number;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          balance?: number;
          lifetime_earned?: number;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          balance?: number;
          lifetime_earned?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      achievements: {
        Row: {
          user_id: string;
          achievement_id: string;
          progress: number | null;
          unlocked_at: string | null;
          reward_awarded: number | null;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          achievement_id: string;
          progress?: number | null;
          unlocked_at?: string | null;
          reward_awarded?: number | null;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          achievement_id?: string;
          progress?: number | null;
          unlocked_at?: string | null;
          reward_awarded?: number | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      challenge_assignments: {
        Row: {
          user_id: string;
          challenge_id: string;
          title: string;
          description: string;
          type: Database['public']['Enums']['challenge_type'];
          game_id: string | null;
          target: number;
          progress: number;
          reward: number;
          completed_at: string | null;
          claimed_at: string | null;
          expires_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          challenge_id: string;
          title: string;
          description: string;
          type: Database['public']['Enums']['challenge_type'];
          game_id?: string | null;
          target: number;
          progress?: number;
          reward?: number;
          completed_at?: string | null;
          claimed_at?: string | null;
          expires_at: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          challenge_id?: string;
          title?: string;
          description?: string;
          type?: Database['public']['Enums']['challenge_type'];
          game_id?: string | null;
          target?: number;
          progress?: number;
          reward?: number;
          completed_at?: string | null;
          claimed_at?: string | null;
          expires_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      game_saves: {
        Row: {
          user_id: string;
          game_id: string;
          payload: Json;
          updated_at: string;
          /** 006. */
          revision?: number;
          write_id?: string | null;
        };
        Insert: {
          user_id: string;
          game_id: string;
          payload: Json;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          game_id?: string;
          payload?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      session_receipts: {
        Row: {
          user_id: string;
          mutation_id: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          mutation_id: string;
          created_at?: string;
        };
        Update: {
          user_id?: string;
          mutation_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      /** 008. What was paid of the earnings that waited in a save. */
      paid_earnings: {
        Row: {
          user_id: string;
          game_id: string;
          claim_id: string;
          score_paid: Json;
          pickups_paid: Json;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      /** 010. What was paid for achievements from before the server paid. */
      achievement_back_pay: {
        Row: {
          id: number;
          user_id: string;
          coins: number;
          achievements: number;
          paid_at: string;
          seen_at: string | null;
        };
        Insert: never;
        Update: { seen_at: string };
        Relationships: [];
      };
      leaderboard_scores: {
        Row: {
          id: string;
          game_id: string;
          period: Database['public']['Enums']['leaderboard_period'];
          period_start: string;
          user_id: string;
          score: number;
          /** 007. 'live', 'late' or null when unknown. */
          arrival: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          game_id: string;
          period: Database['public']['Enums']['leaderboard_period'];
          period_start: string;
          user_id: string;
          score: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          game_id?: string;
          period?: Database['public']['Enums']['leaderboard_period'];
          period_start?: string;
          user_id?: string;
          score?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      leaderboards_view: {
        Row: {
          id: string;
          game_id: string;
          user_id: string;
          username: string;
          avatar: string | null;
          score: number;
          rank: number;
          period: Database['public']['Enums']['leaderboard_period'];
          period_start: string;
          created_at: string | null;
          updated_at: string | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      /** 005. Returns the jsonb described in 005_progression_rewards.sql. */
      commit_arcade_session: {
        Args: {
          _user_id: string;
          _mutation_id: string;
          _expected_games_played: number;
          _game_id: string;
          _score: number;
          _reward: number;
          _bonus_coins: number;
          _play_seconds: number;
          _level: number;
          _experience: number;
          _stats: Json;
          _settings: Json;
          _achievements?: Json;
          _challenges?: Json;
        };
        Returns: Json;
      };
      grant_arcade_achievements: {
        Args: { _user_id: string; _achievements: Json };
        Returns: Json;
      };
      commit_trusted_game_session: {
        Args: {
          _user_id: string;
          _game_id: string;
          _score: number;
          _reward_awarded: number;
          _achievement_ids: string[];
          _next_games_played: number;
          _next_total_play_time: number;
          _next_stats: Json;
          _next_settings: Json;
          _challenge_progress_payload?: Json;
          _client_mutation_id?: string | null;
        };
        Returns: {
          balance: number;
          reward_awarded: number;
          duplicate: boolean;
          achievement_ids: string[];
        }[];
      };
      /** 007. commit_arcade_session, labelling its leaderboard rows. */
      commit_arcade_session_checked: {
        Args: Database['public']['Functions']['commit_arcade_session']['Args'] & {
          _arrival: string;
        };
        Returns: Database['public']['Functions']['commit_arcade_session']['Returns'];
      };
      /** 008. */
      commit_arcade_session_paid: {
        Args: Database['public']['Functions']['commit_arcade_session']['Args'] & {
          _arrival: string | null;
          _paid: Json;
        };
        Returns: Database['public']['Functions']['commit_arcade_session']['Returns'];
      };
      /** 010. `_rewards` is the price of every achievement there is. */
      pay_owed_achievements: {
        Args: { _user_id: string; _rewards: Json };
        Returns: Json;
      };
      /** 010. False for an offensive name, or one that poses as staff. */
      username_allowed: {
        Args: { _name: string };
        Returns: boolean;
      };
      /** 007. Returns how many assignments it added. */
      assign_daily_challenges: {
        Args: {
          _user_id: string;
          _expires_at: string;
          _challenges: Json;
          _retire: string[];
        };
        Returns: number;
      };
      claim_trusted_challenge: {
        Args: { _user_id: string; _challenge_id: string; _reward: number };
        Returns: {
          balance: number;
          reward_awarded: number;
          already_claimed: boolean;
        }[];
      };
      apply_trusted_unlock_purchase: {
        Args: {
          _user_id: string;
          _cost: number;
          _unlocked_tiers: number[];
          _unlocked_games: string[];
        };
        Returns: { balance: number; unlocked_tiers: number[]; unlocked_games: string[] }[];
      };
      upsert_game_save: {
        Args: {
          _game_id: string;
          _payload: Json;
        };
        Returns: string;
      };
      /** 006. Returns the jsonb described in 006_save_revisions.sql. */
      save_game: {
        Args: {
          _game_id: string;
          _payload: Json;
          _base_revision: number;
          _write_id: string;
          _keep_replaced?: boolean;
        };
        Returns: Json;
      };
      record_leaderboard_score: {
        Args: {
          game_id: string;
          score: number;
        };
        Returns: void;
      };
      upsert_leaderboard_score: {
        Args: {
          _user_id: string;
          _game_id: string;
          _period: Database['public']['Enums']['leaderboard_period'];
          _period_start: string;
          _score: number;
        };
        Returns: void;
      };
    };
    Enums: {
      leaderboard_period: 'daily' | 'weekly' | 'monthly' | 'all_time';
      challenge_type: 'daily' | 'weekly';
    };
  };
}
