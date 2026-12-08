export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17";
  };
  public: {
    Tables: {
      bookings: {
        Row: {
          created_at: string;
          id: string;
          kind: string;
          pickup_stop: string | null;
          route: string | null;
          sector: string | null;
          service_date: string;
          slot: string;
          student_id: string;
          sub_route: string | null;
        };
        Insert: {
          created_at?: string;
          id?: string;
          kind: string;
          pickup_stop?: string | null;
          route?: string | null;
          sector?: string | null;
          service_date: string;
          slot: string;
          student_id: string;
          sub_route?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          kind?: string;
          pickup_stop?: string | null;
          route?: string | null;
          sector?: string | null;
          service_date?: string;
          slot?: string;
          student_id?: string;
          sub_route?: string | null;
        };
        Relationships: [];
      };
      daily_pass_requests: {
        Row: {
          created_at: string;
          full_name: string;
          id: string;
          phone: string;
          route: string;
          pickup_stop: string | null;
          service_date: string;
          slot: string | null;
          status: string;
          trip_type: string;
          return_slot: string | null;
          return_pickup_stop: string | null;
          payment_method: string;
          receipt_url: string | null;
          sub_route: string | null;
        };
        Insert: {
          created_at?: string;
          full_name: string;
          id?: string;
          phone: string;
          route: string;
          pickup_stop?: string | null;
          service_date?: string;
          slot?: string | null;
          status?: string;
          trip_type?: string;
          return_slot?: string | null;
          return_pickup_stop?: string | null;
          payment_method?: string;
          receipt_url?: string | null;
          sub_route?: string | null;
        };
        Update: {
          created_at?: string;
          full_name?: string;
          id?: string;
          phone?: string;
          route?: string;
          pickup_stop?: string | null;
          service_date?: string;
          slot?: string | null;
          status?: string;
          trip_type?: string;
          return_slot?: string | null;
          return_pickup_stop?: string | null;
          payment_method?: string;
          receipt_url?: string | null;
          sub_route?: string | null;
        };
        Relationships: [];
      };
      app_settings: {
        Row: {
          id: boolean;
          morning_departure_status: string;
          early_return_status: string;
          special_sunday_active: boolean;
        };
        Insert: {
          id?: boolean;
          morning_departure_status?: string;
          early_return_status?: string;
          special_sunday_active?: boolean;
        };
        Update: {
          id?: boolean;
          morning_departure_status?: string;
          early_return_status?: string;
          special_sunday_active?: boolean;
        };
        Relationships: [];
      };
      boarding_tokens: {
        Row: { token: string; student_id: string; expires_at: string; used_at: string | null };
        Insert: {
          token?: string;
          student_id: string;
          expires_at: string;
          used_at?: string | null;
        };
        Update: {
          token?: string;
          student_id?: string;
          expires_at?: string;
          used_at?: string | null;
        };
        Relationships: [];
      };
      routes: {
        Row: {
          id: string;
          name: string;
          display_order: number;
          whatsapp_group_link: string | null;
        };
        Insert: {
          id?: string;
          name: string;
          display_order?: number;
          whatsapp_group_link?: string | null;
        };
        Update: {
          id?: string;
          name?: string;
          display_order?: number;
          whatsapp_group_link?: string | null;
        };
        Relationships: [];
      };
      stops: {
        Row: { id: string; route_id: string; name: string; display_order: number };
        Insert: { id?: string; route_id: string; name: string; display_order?: number };
        Update: { id?: string; route_id?: string; name?: string; display_order?: number };
        Relationships: [];
      };
      opt_outs: {
        Row: {
          created_at: string;
          id: string;
          service_date: string;
          student_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          service_date: string;
          student_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          service_date?: string;
          student_id?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string;
          full_name: string;
          id: string;
          phone: string | null;
          photo_url: string | null;
          pickup_stop: string | null;
          route: string | null;
          subscription_type: string;
          payment_status: string;
          initial_amount_paid: number;
          second_installment_amount: number | null;
          payment_method: string | null;
          installment_status: string;
          assigned_route: string | null;
          whatsapp_invited_at: string | null;
          must_change_password: boolean;
          trips_remaining: number;
          trips_total: number;
          username: string | null;
        };
        Insert: {
          created_at?: string;
          full_name?: string;
          id: string;
          phone?: string | null;
          photo_url?: string | null;
          pickup_stop?: string | null;
          route?: string | null;
          subscription_type?: string;
          payment_status?: string;
          initial_amount_paid?: number;
          second_installment_amount?: number | null;
          payment_method?: string | null;
          installment_status?: string;
          assigned_route?: string | null;
          whatsapp_invited_at?: string | null;
          must_change_password?: boolean;
          trips_remaining?: number;
          trips_total?: number;
          username?: string | null;
        };
        Update: {
          created_at?: string;
          full_name?: string;
          id?: string;
          phone?: string | null;
          photo_url?: string | null;
          pickup_stop?: string | null;
          route?: string | null;
          subscription_type?: string;
          payment_status?: string;
          initial_amount_paid?: number;
          second_installment_amount?: number | null;
          payment_method?: string | null;
          installment_status?: string;
          assigned_route?: string | null;
          whatsapp_invited_at?: string | null;
          must_change_password?: boolean;
          trips_remaining?: number;
          trips_total?: number;
          username?: string | null;
        };
        Relationships: [];
      };
      installment_collections: {
        Row: {
          id: string;
          student_id: string;
          amount: number;
          confirmed_by: string | null;
          confirmed_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          amount: number;
          confirmed_by?: string | null;
          confirmed_at?: string;
        };
        Update: {
          id?: string;
          student_id?: string;
          amount?: number;
          confirmed_by?: string | null;
          confirmed_at?: string;
        };
        Relationships: [];
      };
      trip_transactions: {
        Row: {
          id: string;
          student_id: string;
          amount: number;
          description: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          amount: number;
          description: string;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          student_id?: string;
          amount?: number;
          description?: string;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      exam_bookings: {
        Row: {
          id: string;
          full_name: string;
          phone: string;
          exam_date: string;
          pickup_stop: string;
          pickup_time: string;
          status: string;
          pass_token: string | null;
          is_scanned: boolean;
          scanned_at: string | null;
          scanned_by: string | null;
          has_companion: boolean;
          companion_name: string | null;
          companion_relation: string | null;
          receipt_url: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          full_name: string;
          phone: string;
          exam_date: string;
          pickup_stop: string;
          pickup_time: string;
          status?: string;
          pass_token?: string | null;
          is_scanned?: boolean;
          scanned_at?: string | null;
          scanned_by?: string | null;
          has_companion?: boolean;
          companion_name?: string | null;
          companion_relation?: string | null;
          receipt_url?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          phone?: string;
          exam_date?: string;
          pickup_stop?: string;
          pickup_time?: string;
          status?: string;
          pass_token?: string | null;
          is_scanned?: boolean;
          scanned_at?: string | null;
          scanned_by?: string | null;
          has_companion?: boolean;
          companion_name?: string | null;
          companion_relation?: string | null;
          receipt_url?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      scans: {
        Row: {
          id: string;
          scanned_at: string;
          scanned_by: string | null;
          scanned_via_override: boolean;
          service_date: string;
          slot: string | null;
          student_id: string;
        };
        Insert: {
          id?: string;
          scanned_at?: string;
          scanned_by?: string | null;
          scanned_via_override?: boolean;
          service_date?: string;
          slot?: string | null;
          student_id: string;
        };
        Update: {
          id?: string;
          scanned_at?: string;
          scanned_by?: string | null;
          scanned_via_override?: boolean;
          service_date?: string;
          slot?: string | null;
          student_id?: string;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      guest_passes: {
        Row: {
          id: string;
          request_id: string;
          full_name: string;
          phone: string;
          route: string;
          pickup_stop: string | null;
          slot: string;
          service_date: string;
          pass_token: string;
          is_scanned: boolean;
          scanned_at: string | null;
          scanned_by: string | null;
          kind: string;
          created_at: string;
          sub_route: string | null;
        };
        Insert: {
          id?: string;
          request_id: string;
          full_name: string;
          phone: string;
          route: string;
          pickup_stop?: string | null;
          slot: string;
          service_date: string;
          pass_token?: string;
          is_scanned?: boolean;
          scanned_at?: string | null;
          scanned_by?: string | null;
          kind?: string;
          created_at?: string;
          sub_route?: string | null;
        };
        Update: {
          id?: string;
          request_id?: string;
          full_name?: string;
          phone?: string;
          route?: string;
          pickup_stop?: string | null;
          slot?: string;
          service_date?: string;
          pass_token?: string;
          is_scanned?: boolean;
          scanned_at?: string | null;
          scanned_by?: string | null;
          kind?: string;
          created_at?: string;
          sub_route?: string | null;
        };
        Relationships: [];
      };
      walk_in_passengers: {
        Row: {
          id: string;
          route: string;
          slot: string;
          kind: string;
          service_date: string;
          scanned_by: string | null;
          scanned_at: string;
          note: string | null;
        };
        Insert: {
          id?: string;
          route: string;
          slot: string;
          kind: string;
          service_date: string;
          scanned_by?: string | null;
          scanned_at?: string;
          note?: string | null;
        };
        Update: {
          id?: string;
          route?: string;
          slot?: string;
          kind?: string;
          service_date?: string;
          scanned_by?: string | null;
          scanned_at?: string;
          note?: string | null;
        };
        Relationships: [];
      };
      tourism_trips: {
        Row: {
          id: string;
          slug: string;
          title: string;
          subtitle: string | null;
          trip_date: string;
          price_per_person: number;
          friends_price: number;
          friends_group_size: number;
          payment_instructions: string | null;
          terms: string[];
          is_active: boolean;
          is_friends_offer_active: boolean;
          created_at: string;
          destination: string | null;
          description: string | null;
          departure_time: string | null;
          return_time: string | null;
          pickup_points: Json;
          itinerary: Json;
          includes: string[] | null;
          excludes: string[] | null;
          max_seats: number | null;
          cover_image_url: string | null;
          booking_deadline: string | null;
          status: string;
        };
        // slug is trigger-generated when omitted/''. is_active is a
        // trigger-maintained mirror of status — it is deliberately
        // absent here; the client must never write it.
        Insert: {
          id?: string;
          slug?: string;
          title: string;
          subtitle?: string | null;
          trip_date: string;
          price_per_person: number;
          friends_price?: number;
          friends_group_size?: number;
          payment_instructions?: string | null;
          terms?: string[];
          is_friends_offer_active?: boolean;
          created_at?: string;
          destination?: string | null;
          description?: string | null;
          departure_time?: string | null;
          return_time?: string | null;
          pickup_points?: Json;
          itinerary?: Json;
          includes?: string[] | null;
          excludes?: string[] | null;
          max_seats?: number | null;
          cover_image_url?: string | null;
          booking_deadline?: string | null;
          status?: string;
        };
        Update: {
          id?: string;
          slug?: string;
          title?: string;
          subtitle?: string | null;
          trip_date?: string;
          price_per_person?: number;
          friends_price?: number;
          friends_group_size?: number;
          payment_instructions?: string | null;
          terms?: string[];
          is_friends_offer_active?: boolean;
          created_at?: string;
          destination?: string | null;
          description?: string | null;
          departure_time?: string | null;
          return_time?: string | null;
          pickup_points?: Json;
          itinerary?: Json;
          includes?: string[] | null;
          excludes?: string[] | null;
          max_seats?: number | null;
          cover_image_url?: string | null;
          booking_deadline?: string | null;
          status?: string;
        };
        Relationships: [];
      };
      tourism_trip_secrets: {
        Row: {
          trip_id: string;
          whatsapp_group_link: string | null;
        };
        Insert: {
          trip_id: string;
          whatsapp_group_link?: string | null;
        };
        Update: {
          trip_id?: string;
          whatsapp_group_link?: string | null;
        };
        Relationships: [];
      };
      trip_bookings: {
        Row: {
          id: string;
          trip_id: string;
          package_type: string;
          status: string;
          amount: number;
          sender_phone: string;
          payment_method: string;
          receipt_path: string;
          pass_token: string;
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
          pickup_point: string | null;
          refund_amount: number;
          refunded_at: string | null;
          refund_reason: string | null;
          refunded_by: string | null;
        };
        Insert: {
          id?: string;
          trip_id: string;
          package_type: string;
          status?: string;
          amount: number;
          sender_phone: string;
          payment_method: string;
          receipt_path: string;
          pass_token?: string;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
          pickup_point?: string | null;
          refund_amount?: number;
          refunded_at?: string | null;
          refund_reason?: string | null;
          refunded_by?: string | null;
        };
        Update: {
          id?: string;
          trip_id?: string;
          package_type?: string;
          status?: string;
          amount?: number;
          sender_phone?: string;
          payment_method?: string;
          receipt_path?: string;
          pass_token?: string;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
          pickup_point?: string | null;
          refund_amount?: number;
          refunded_at?: string | null;
          refund_reason?: string | null;
          refunded_by?: string | null;
        };
        Relationships: [];
      };
      trip_booking_passengers: {
        Row: {
          id: string;
          booking_id: string;
          position: number;
          full_name: string;
          phone: string;
          boarded_at: string | null;
          boarded_by: string | null;
        };
        Insert: {
          id?: string;
          booking_id: string;
          position: number;
          full_name: string;
          phone: string;
          boarded_at?: string | null;
          boarded_by?: string | null;
        };
        Update: {
          id?: string;
          booking_id?: string;
          position?: number;
          full_name?: string;
          phone?: string;
          boarded_at?: string | null;
          boarded_by?: string | null;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          user_agent: string | null;
          created_at: string;
          last_seen_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          user_agent?: string | null;
          created_at?: string;
          last_seen_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          endpoint?: string;
          p256dh?: string;
          auth?: string;
          user_agent?: string | null;
          created_at?: string;
          last_seen_at?: string;
        };
        Relationships: [];
      };
      payment_blocks: {
        Row: {
          student_id: string;
          is_blocked: boolean;
          reason: string;
          note: string | null;
          blocked_at: string;
          blocked_by: string | null;
          unblocked_at: string | null;
          unblocked_by: string | null;
          unblock_count: number;
        };
        Insert: {
          student_id: string;
          is_blocked?: boolean;
          reason?: string;
          note?: string | null;
          blocked_at?: string;
          blocked_by?: string | null;
          unblocked_at?: string | null;
          unblocked_by?: string | null;
          unblock_count?: number;
        };
        Update: {
          student_id?: string;
          is_blocked?: boolean;
          reason?: string;
          note?: string | null;
          blocked_at?: string;
          blocked_by?: string | null;
          unblocked_at?: string | null;
          unblocked_by?: string | null;
          unblock_count?: number;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      list_payment_blocks: {
        Args: Record<string, never>;
        Returns: {
          student_id: string;
          full_name: string;
          phone: string | null;
          route: string | null;
          is_blocked: boolean;
          reason: string;
          note: string | null;
          blocked_at: string;
          unblocked_at: string | null;
          unblock_count: number;
        }[];
      };
      set_payment_block: {
        Args: { p_student_id: string; p_blocked: boolean; p_note?: string | null };
        Returns: Json;
      };
      search_students_for_block: {
        Args: { p_query: string };
        Returns: {
          student_id: string;
          full_name: string;
          phone: string | null;
          route: string | null;
          is_blocked: boolean;
        }[];
      };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_staff: { Args: { _user_id: string }; Returns: boolean };
      save_push_subscription: {
        Args: {
          p_endpoint: string;
          p_p256dh: string;
          p_auth: string;
          p_user_agent: string | null;
        };
        Returns: Json;
      };
      remove_push_subscription: {
        Args: { p_endpoint: string };
        Returns: Json;
      };
      is_admin: { Args: { _user_id: string }; Returns: boolean };
      generate_boarding_token: {
        Args: Record<string, never>;
        Returns: Json;
      };
      scan_pass: {
        Args: { p_token: string; p_slot: string; p_service_date: string | null };
        Returns: Json;
      };
      scan_pass_override: {
        Args: { p_token: string; p_slot: string };
        Returns: Json;
      };
      scan_guest_pass: { Args: { p_token: string }; Returns: Json };
      log_walk_in_passenger: {
        Args: {
          p_route: string;
          p_slot: string;
          p_kind: string;
          p_service_date: string | null;
          p_note: string | null;
        };
        Returns: Json;
      };
      undo_walk_in_passenger: {
        Args: {
          p_route: string;
          p_slot: string;
          p_kind: string;
          p_service_date?: string | null | undefined;
        };
        Returns: Json;
      };
      fleet_manifest_report: {
        Args: { p_date: string | null };
        Returns: {
          route: string;
          morning_scans: number;
          morning_6am: number;
          morning_8am: number;
          morning_9am: number;
          early_return_passengers: number;
          opted_out_count: number;
          remaining_for_4pm: number;
          recommended_bus: string;
          morning_10am: number;
        }[];
      };
      list_staff_users: {
        Args: Record<string, never>;
        Returns: {
          user_id: string;
          full_name: string;
          phone: string | null;
          email: string;
          role: string;
          is_active: boolean;
          assigned_route: string | null;
        }[];
      };
      list_students_for_credentials: {
        Args: Record<string, never>;
        Returns: {
          user_id: string;
          full_name: string;
          phone: string | null;
          username: string | null;
          email: string;
        }[];
      };
      list_installment_students: {
        Args: Record<string, never>;
        Returns: {
          user_id: string;
          full_name: string;
          phone: string | null;
          route: string | null;
          initial_amount_paid: number;
          second_installment_amount: number | null;
          payment_method: string | null;
          installment_status: string;
        }[];
      };
      confirm_second_installment: {
        Args: { p_student_id: string };
        Returns: Json;
      };
      get_pending_second_installment_students: {
        Args: Record<string, never>;
        Returns: {
          student_id: string;
          full_name: string;
          phone: string | null;
          route: string | null;
          amount_paid: number;
          remaining_balance: number;
        }[];
      };
      apply_4pm_noshow_deduction: {
        Args: { p_date: string | null };
        Returns: Json;
      };
      reset_student_trips: {
        Args: { p_student_id: string; p_remaining_trips: number };
        Returns: Json;
      };
      list_package_students: {
        Args: Record<string, never>;
        Returns: {
          user_id: string;
          full_name: string;
          phone: string | null;
          route: string | null;
          trips_remaining: number;
          trips_total: number;
        }[];
      };
      list_route_package_students: {
        Args: { p_route: string | null };
        Returns: {
          user_id: string;
          full_name: string;
          phone: string | null;
          route: string | null;
          pickup_stop: string | null;
          photo_url: string | null;
          trips_remaining: number;
          trips_total: number;
        }[];
      };
      set_special_sunday_active: {
        Args: { p_active: boolean };
        Returns: undefined;
      };
      set_trip_type_override: {
        Args: { p_kind: string; p_status: string };
        Returns: undefined;
      };
      get_slot_totals: {
        Args: { p_date: string };
        Returns: { kind: string; slot: string; total: number }[];
      };
      list_approved_daily_passes: {
        Args: { p_date?: string | null | undefined };
        Returns: {
          id: string;
          full_name: string;
          phone: string;
          route: string;
          pickup_stop: string | null;
          trip_type: string;
          payment_method: string;
          amount: number;
          service_date: string;
          created_at: string;
          approved_by_name: string | null;
        }[];
      };
      log_collection: {
        Args: {
          p_student_name: string;
          p_amount: number;
          p_payment_method: string;
          p_route: string;
          p_receipt_url?: string | null | undefined;
        };
        Returns: Json;
      };
      get_collections_summary: {
        Args: { p_date?: string | null | undefined };
        Returns: {
          route: string;
          collected_by_name: string;
          cash_total: number;
          instapay_total: number;
          grand_total: number;
        }[];
      };
      list_collections: {
        Args: { p_date?: string | null | undefined };
        Returns: {
          id: string;
          student_name: string;
          amount: number;
          payment_method: string;
          receipt_url: string | null;
          route: string;
          collected_by: string | null;
          collected_by_name: string | null;
          collected_at: string;
        }[];
      };
      get_early_return_slot_summary: {
        Args: { p_date?: string | null | undefined };
        Returns: {
          slot: string;
          total_booked: number;
          qr_scanned: number;
          walk_in_count: number;
          total_onboard: number;
        }[];
      };
      get_morning_departure_route_summary: {
        Args: { p_date?: string | null | undefined };
        Returns: {
          route: string;
          slot: string;
          total_booked: number;
          qr_scanned: number;
          walk_in_count: number;
          total_onboard: number;
        }[];
      };
      list_bus_schedules: {
        Args: { p_route: string | null };
        Returns: {
          id: string;
          route_name: string;
          time_slot: string;
          kind: string;
          is_active: boolean;
          display_order: number;
        }[];
      };
      list_active_slots_for_route: {
        Args: { p_route: string };
        Returns: { time_slot: string; kind: string }[];
      };
      toggle_bus_schedule: {
        Args: { p_id: string; p_is_active: boolean };
        Returns: undefined;
      };
      upsert_bus_schedule: {
        Args: { p_route: string; p_time_slot: string; p_kind: string; p_id: string | null };
        Returns: string;
      };
      delete_bus_schedule: {
        Args: { p_id: string };
        Returns: undefined;
      };
      list_all_students_for_migration: {
        Args: Record<string, never>;
        Returns: {
          user_id: string;
          full_name: string;
          phone: string | null;
          username: string | null;
        }[];
      };
      mark_password_changed: {
        Args: Record<string, never>;
        Returns: undefined;
      };
      list_route_student_accounts: {
        Args: { p_route: string | null };
        Returns: {
          user_id: string;
          full_name: string;
          phone: string | null;
          route: string | null;
          photo_url: string | null;
          must_change_password: boolean;
          subscription_type: string;
        }[];
      };
      flag_password_reset: {
        Args: { p_student_id: string };
        Returns: undefined;
      };
      adjust_student_trips: {
        Args: { p_student_id: string; p_delta: number; p_reason: string | null };
        Returns: Json;
      };
      set_student_total_used: {
        Args: {
          p_student_id: string;
          p_target_total_used: number;
          p_force?: boolean;
        };
        Returns: Json;
      };
      get_route_stop_breakdown: {
        Args: { p_route: string | null; p_service_date: string | null };
        Returns: {
          route: string | null;
          pickup_stop: string | null;
          stop_order: number | null;
          student_id: string | null;
          full_name: string;
          phone: string | null;
          photo_url: string | null;
          subscription_type: string;
          payment_status: string;
          source: string;
          payment_method: string | null;
        }[];
      };
      get_route_stop_breakdown_by_slot: {
        Args: { p_route: string | null; p_service_date: string | null; p_slot: string | null };
        Returns: {
          route: string | null;
          pickup_stop: string | null;
          stop_order: number | null;
          student_id: string | null;
          full_name: string;
          phone: string | null;
          photo_url: string | null;
          subscription_type: string;
          payment_status: string;
          source: string;
          payment_method: string | null;
          slot: string | null;
        }[];
      };
      get_route_stop_breakdown_by_slot_v2: {
        Args: { p_route: string | null; p_service_date: string | null; p_slot: string | null };
        Returns: {
          route: string | null;
          pickup_stop: string | null;
          stop_order: number | null;
          student_id: string | null;
          full_name: string;
          phone: string | null;
          photo_url: string | null;
          subscription_type: string;
          payment_status: string;
          source: string;
          payment_method: string | null;
          slot: string | null;
          sub_route: string | null;
        }[];
      };
      count_today_scanned_exam_passes: {
        Args: Record<string, never>;
        Returns: number;
      };
      count_today_scanned_passengers: {
        Args: {
          p_slot: string;
          p_date?: string | undefined;
          p_route?: string | null | undefined;
        };
        Returns: number;
      };
      check_exam_duplicate: {
        Args: { p_phone: string; p_exam_date: string };
        Returns: boolean;
      };
      get_exam_pass: {
        Args: { p_token: string };
        Returns: {
          full_name: string;
          exam_date: string;
          pickup_stop: string;
          pickup_time: string;
          status: string;
          has_companion: boolean;
          companion_name: string | null;
        }[];
      };
      decide_exam_booking: {
        Args: { p_id: string; p_action: string };
        Returns: Json;
      };
      update_staff_user: {
        Args: {
          p_user_id: string;
          p_full_name: string;
          p_phone: string;
          p_role: string;
          p_assigned_route: string | null;
        };
        Returns: Json;
      };
      list_my_route_students: {
        Args: Record<string, never>;
        Returns: {
          user_id: string;
          full_name: string;
          phone: string | null;
          pickup_stop: string | null;
          subscription_type: string;
          trips_remaining: number;
          trips_total: number;
          whatsapp_invited_at: string | null;
          username: string | null;
          photo_url: string | null;
        }[];
      };
      list_all_students: {
        Args: { p_route: string | null };
        Returns: {
          user_id: string;
          full_name: string;
          phone: string | null;
          route: string | null;
          pickup_stop: string | null;
          subscription_type: string;
          payment_status: string;
          trips_remaining: number;
          trips_total: number;
          whatsapp_invited_at: string | null;
          username: string | null;
          photo_url: string | null;
        }[];
      };
      set_route_whatsapp_link: {
        Args: { p_route: string; p_link: string };
        Returns: undefined;
      };
      list_routes_with_whatsapp_links: {
        Args: Record<string, never>;
        Returns: { route: string; whatsapp_group_link: string | null }[];
      };
      list_route_students_for_whatsapp: {
        Args: { p_route: string | null };
        Returns: {
          user_id: string;
          full_name: string;
          phone: string | null;
          route: string | null;
          whatsapp_invited_at: string | null;
        }[];
      };
      mark_whatsapp_invited: {
        Args: { p_student_ids: string[] };
        Returns: number;
      };
      reset_whatsapp_invited: {
        Args: { p_student_ids: string[] };
        Returns: number;
      };
      reset_route_whatsapp_status: {
        Args: { p_route: string | null };
        Returns: number;
      };
      list_confirmed_daily_passes: {
        Args: Record<string, never>;
        Returns: {
          full_name: string;
          phone: string;
          route: string;
          pickup_stop: string | null;
          slot: string;
          kind: string;
          payment_method: string;
          is_scanned: boolean;
          scanned_at: string | null;
          scanned_by_name: string | null;
          created_at: string;
        }[];
      };
      decide_daily_pass_request: {
        Args: { p_request_id: string; p_action: string };
        Returns: Json;
      };
      get_guest_pass: {
        Args: { p_token: string };
        Returns: {
          full_name: string;
          route: string;
          pickup_stop: string | null;
          slot: string;
          service_date: string;
          is_scanned: boolean;
          kind: string;
        }[];
      };
      submit_trip_booking: {
        Args: {
          p_trip_id: string;
          p_package: string;
          p_sender_phone: string;
          p_payment_method: string;
          p_receipt_path: string;
          p_passengers: Json;
          p_pickup_point?: string | null;
        };
        Returns: Json;
      };
      review_trip_booking: {
        Args: { p_booking_id: string; p_status: string };
        Returns: Json;
      };
      refund_trip_booking: {
        Args: { p_booking_id: string; p_refund_amount: number; p_reason?: string };
        Returns: Json;
      };
      list_open_tourism_trips: {
        Args: Record<string, never>;
        Returns: Json;
      };
      get_open_tourism_trip: {
        Args: { p_slug: string };
        Returns: Json;
      };
      admin_list_tourism_trips: {
        Args: Record<string, never>;
        Returns: Json;
      };
      get_trip_pass: {
        Args: { p_token: string };
        Returns: Json;
      };
      scan_trip_pass: {
        Args: { p_token: string };
        Returns: Json;
      };
      scan_trip_pass_test: {
        Args: { p_token: string };
        Returns: Json;
      };
      board_trip_passengers: {
        Args: { p_token: string; p_passenger_ids?: string[] | null };
        Returns: Json;
      };
    };
    Enums: {
      app_role: "admin" | "supervisor" | "student";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "supervisor", "student"],
    },
  },
} as const;
