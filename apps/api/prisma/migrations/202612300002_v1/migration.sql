BEGIN;

-- CreateEnum
CREATE TYPE "role" AS ENUM ('student', 'agent', 'admin');

-- CreateEnum
CREATE TYPE "user_status" AS ENUM ('active', 'suspended', 'deleted');

-- CreateEnum
CREATE TYPE "contact_method" AS ENUM ('phone', 'email', 'wechat', 'line');

-- CreateEnum
CREATE TYPE "verify_status" AS ENUM ('none', 'pending', 'approved', 'rejected', 'revoked');

-- CreateEnum
CREATE TYPE "school_type" AS ENUM ('university', 'vocational', 'language');

-- CreateEnum
CREATE TYPE "property_status" AS ENUM ('draft', 'in_review', 'published', 'rejected', 'hidden', 'rented', 'deleted');

-- CreateEnum
CREATE TYPE "property_tag" AS ENUM ('studentOk', 'foreignerOk', 'noGuarantor', 'overseasScreening', 'noKeyMoney', 'noDeposit', 'lowInitialCost', 'nearStation', 'freeInternet', 'furnished', 'autoLock', 'elevator', 'deliveryBox', 'cornerRoom', 'southFacing', 'newlyBuilt', 'separateBath', 'petsOk', 'sharingOk', 'womenOnly');

-- CreateEnum
CREATE TYPE "building_structure" AS ENUM ('wood', 'light_steel', 'steel', 'rc', 'src');

-- CreateEnum
CREATE TYPE "cost_code" AS ENUM ('firstRent', 'mgmtFee', 'deposit', 'keyMoney', 'agencyFee', 'guarantorFee', 'fireInsurance', 'keyExchange', 'other');

-- CreateEnum
CREATE TYPE "owner_type" AS ENUM ('property', 'contract');

-- CreateEnum
CREATE TYPE "photo_kind" AS ENUM ('photo', 'floorplan');

-- CreateEnum
CREATE TYPE "inquiry_status" AS ENUM ('new', 'contacted', 'viewing', 'signed', 'lost', 'closed');

-- CreateEnum
CREATE TYPE "outcome" AS ENUM ('pending', 'looking', 'signed', 'none');

-- CreateEnum
CREATE TYPE "claim_status" AS ENUM ('pending', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "viewing_status" AS ENUM ('requested', 'rescheduling', 'confirmed', 'completed', 'no_show', 'cancelled');

-- CreateEnum
CREATE TYPE "viewing_mode" AS ENUM ('onsite', 'online');

-- CreateEnum
CREATE TYPE "application_status" AS ENUM ('pending', 'approved', 'completed', 'rejected', 'withdrawn', 'cancelled');

-- CreateEnum
CREATE TYPE "contract_status" AS ENUM ('draft', 'agent_confirmed', 'signed', 'terminated', 'cancelled');

-- CreateEnum
CREATE TYPE "photo_phase" AS ENUM ('move_in', 'move_out');

-- CreateEnum
CREATE TYPE "statement_status" AS ENUM ('generated', 'sent', 'confirmed', 'disputed', 'invoiced', 'paid', 'overdue');

-- CreateEnum
CREATE TYPE "line_kind" AS ENUM ('inquiry', 'deal', 'reversal');

-- CreateEnum
CREATE TYPE "report_status" AS ENUM ('open', 'investigating', 'resolved', 'dismissed');

-- CreateEnum
CREATE TYPE "report_target" AS ENUM ('agent', 'property', 'inquiry', 'message', 'user');

-- CreateEnum
CREATE TYPE "report_reason" AS ENUM ('bypass', 'fake_listing', 'fraud', 'harassment', 'other');

-- CreateEnum
CREATE TYPE "alert_type" AS ENUM ('outcome_mismatch', 'bypass_reported', 'leased_without_deal');

-- CreateEnum
CREATE TYPE "alert_status" AS ENUM ('open', 'resolved');

-- CreateEnum
CREATE TYPE "message_type" AS ENUM ('text', 'image');

-- CreateEnum
CREATE TYPE "file_purpose" AS ENUM ('avatar', 'property', 'chat', 'contract', 'evidence', 'license');

-- CreateEnum
CREATE TYPE "stay_type" AS ENUM ('minpaku', 'hotel', 'apartment', 'house');

-- CreateEnum
CREATE TYPE "stay_order_status" AS ENUM ('pending', 'confirmed', 'rejected', 'checked_in', 'completed', 'cancelled');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "role" "role" NOT NULL DEFAULT 'student',
    "email" TEXT,
    "phone" TEXT,
    "google_sub" TEXT,
    "nickname" TEXT NOT NULL,
    "avatar_key" UUID,
    "nationality" TEXT,
    "birth_date" DATE,
    "locale" TEXT NOT NULL DEFAULT 'zh',
    "school_id" UUID,
    "status" "user_status" NOT NULL DEFAULT 'active',
    "last_active_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "onboarded" BOOLEAN NOT NULL DEFAULT false,
    "notify" BOOLEAN NOT NULL DEFAULT true,
    "privacy" BOOLEAN NOT NULL DEFAULT true,
    "totp_secret" TEXT,
    "totp_last_step" INTEGER,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_contacts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_id" UUID NOT NULL,
    "method" "contact_method" NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "user_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_id" UUID NOT NULL,
    "company" TEXT NOT NULL,
    "license_no" TEXT NOT NULL,
    "representative" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "license_file_key" UUID NOT NULL,
    "verify_status" "verify_status" NOT NULL DEFAULT 'pending',
    "reject_reason" TEXT,
    "rating" DECIMAL(3,2) NOT NULL DEFAULT 0,
    "review_count" INTEGER NOT NULL DEFAULT 0,
    "deal_count" INTEGER NOT NULL DEFAULT 0,
    "credit_score" INTEGER NOT NULL DEFAULT 60,

    CONSTRAINT "agents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schools" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "name_ja" TEXT NOT NULL,
    "name_kana" TEXT NOT NULL,
    "name_zh" TEXT NOT NULL,
    "name_en" TEXT,
    "aliases" TEXT[],
    "type" "school_type" NOT NULL,
    "prefecture" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "nearest_station_id" UUID,

    CONSTRAINT "schools_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "name_ja" TEXT NOT NULL,
    "name_kana" TEXT NOT NULL,
    "name_zh" TEXT NOT NULL,
    "aliases" TEXT[],
    "lines" TEXT[],
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "stations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "properties" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "agent_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "building_name" TEXT,
    "prefecture" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "address_public" TEXT NOT NULL,
    "address_full" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "layout" TEXT NOT NULL,
    "size_sqm" DECIMAL(8,2) NOT NULL,
    "floor" INTEGER NOT NULL,
    "total_floors" INTEGER NOT NULL,
    "orientation" TEXT,
    "structure" "building_structure",
    "built_year" INTEGER,
    "rent" INTEGER NOT NULL,
    "mgmt_fee" INTEGER NOT NULL,
    "available_from" DATE,
    "tags" "property_tag"[],
    "description" TEXT NOT NULL,
    "source_locale" TEXT NOT NULL DEFAULT 'ja',
    "status" "property_status" NOT NULL DEFAULT 'draft',
    "reject_reason" TEXT,
    "delist_reason" TEXT,
    "delist_note" TEXT,
    "view_count" INTEGER NOT NULL DEFAULT 0,
    "availability_confirmed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMPTZ(3),
    "first_school_id" UUID,
    "art" INTEGER NOT NULL DEFAULT 0,
    "i18n_json" JSONB NOT NULL DEFAULT '{}',
    "needs_review" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "properties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_stations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "property_id" UUID NOT NULL,
    "station_id" UUID NOT NULL,
    "line" TEXT NOT NULL,
    "walk_min" INTEGER NOT NULL,
    "sort" INTEGER NOT NULL,

    CONSTRAINT "property_stations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_photos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "property_id" UUID NOT NULL,
    "file_key" UUID NOT NULL,
    "kind" "photo_kind" NOT NULL,
    "sort" INTEGER NOT NULL,

    CONSTRAINT "property_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cost_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "owner_type" "owner_type" NOT NULL,
    "owner_id" UUID NOT NULL,
    "code" "cost_code" NOT NULL,
    "months" DECIMAL(8,2),
    "amount" INTEGER,
    "label" TEXT,
    "refundable" BOOLEAN NOT NULL DEFAULT false,
    "confirmed" BOOLEAN NOT NULL DEFAULT true,
    "sort" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "cost_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_views" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "property_id" UUID NOT NULL,
    "visitor" TEXT NOT NULL,
    "seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "property_views_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inquiries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "no" TEXT NOT NULL,
    "property_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "agent_id" UUID NOT NULL,
    "thread_id" UUID NOT NULL,
    "status" "inquiry_status" NOT NULL DEFAULT 'new',
    "contacted_at" TIMESTAMPTZ(3),
    "signed_at" TIMESTAMPTZ(3),
    "signed_rent" INTEGER,
    "marked_signed_at" TIMESTAMPTZ(3),
    "marked_rent" INTEGER,
    "followup_due_at" TIMESTAMPTZ(3) NOT NULL,
    "followup_sent_at" TIMESTAMPTZ(3),
    "followup_count" INTEGER NOT NULL DEFAULT 0,
    "user_outcome" "outcome" NOT NULL DEFAULT 'pending',
    "user_outcome_at" TIMESTAMPTZ(3),
    "bypass_reported" BOOLEAN NOT NULL DEFAULT false,
    "claim_status" "claim_status",
    "property_snapshot" JSONB NOT NULL,
    "contact_method" "contact_method",
    "contact_value" TEXT,
    "note" TEXT,
    "outcome_note" TEXT,

    CONSTRAINT "inquiries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inquiry_claims" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "inquiry_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "claim_status" NOT NULL DEFAULT 'pending',
    "admin_note" TEXT,

    CONSTRAINT "inquiry_claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "viewings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "inquiry_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "agent_id" UUID NOT NULL,
    "mode" "viewing_mode" NOT NULL,
    "candidate_slots" JSONB NOT NULL,
    "confirmed_slot" JSONB,
    "contact_method" "contact_method" NOT NULL,
    "contact_value" TEXT NOT NULL,
    "note" TEXT,
    "meeting_place" TEXT,
    "status" "viewing_status" NOT NULL DEFAULT 'requested',
    "cancelled_by" UUID,
    "cancel_reason" TEXT,

    CONSTRAINT "viewings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_applications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "inquiry_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "agent_id" UUID NOT NULL,
    "viewing_id" UUID,
    "skip_viewing_reason" TEXT,
    "desired_move_in_date" DATE NOT NULL,
    "occupants" INTEGER NOT NULL,
    "message" TEXT,
    "status" "application_status" NOT NULL DEFAULT 'pending',
    "decision_note" TEXT,

    CONSTRAINT "contract_applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contracts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "application_id" UUID NOT NULL,
    "monthly_rent" INTEGER NOT NULL,
    "mgmt_fee" INTEGER NOT NULL,
    "terms" JSONB NOT NULL DEFAULT '[]',
    "note" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "agent_confirmed_at" TIMESTAMPTZ(3),
    "tenant_confirmed_at" TIMESTAMPTZ(3),
    "signed_at" TIMESTAMPTZ(3),
    "status" "contract_status" NOT NULL DEFAULT 'draft',
    "end_reason" TEXT,
    "ended_at" TIMESTAMPTZ(3),

    CONSTRAINT "contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_files" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "contract_id" UUID NOT NULL,
    "file_key" UUID NOT NULL,
    "uploaded_by" UUID NOT NULL,
    "version" INTEGER NOT NULL,

    CONSTRAINT "contract_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lease_photos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "contract_id" UUID NOT NULL,
    "phase" "photo_phase" NOT NULL,
    "file_key" UUID NOT NULL,
    "caption" TEXT,
    "taken_at" TIMESTAMPTZ(3),

    CONSTRAINT "lease_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reviews" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "contract_id" UUID NOT NULL,
    "reviewer_id" UUID NOT NULL,
    "reviewee_id" UUID NOT NULL,
    "stars" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "revealed_at" TIMESTAMPTZ(3),

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_fees" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "agent_id" UUID NOT NULL,
    "inquiry_id" UUID NOT NULL,
    "contract_id" UUID,
    "monthly_rent" INTEGER NOT NULL,
    "rate_bp" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "month" TEXT NOT NULL,
    "reversed_at" TIMESTAMPTZ(3),
    "reversal_month" TEXT,

    CONSTRAINT "service_fees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_statements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "agent_id" UUID NOT NULL,
    "month" TEXT NOT NULL,
    "inquiry_count" INTEGER NOT NULL DEFAULT 0,
    "deal_count" INTEGER NOT NULL DEFAULT 0,
    "amount" DECIMAL(16,0) NOT NULL DEFAULT 0,
    "status" "statement_status" NOT NULL DEFAULT 'generated',
    "sent_at" TIMESTAMPTZ(3),
    "confirmed_at" TIMESTAMPTZ(3),
    "dispute_note" TEXT,
    "paid_at" TIMESTAMPTZ(3),

    CONSTRAINT "agent_statements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "statement_lines" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "statement_id" UUID NOT NULL,
    "inquiry_id" UUID NOT NULL,
    "kind" "line_kind" NOT NULL,
    "amount" INTEGER NOT NULL,

    CONSTRAINT "statement_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partner_agreements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "agent_id" UUID NOT NULL,
    "file_key" UUID NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE,
    "note" TEXT,
    "uploaded_by" UUID NOT NULL,

    CONSTRAINT "partner_agreements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reports" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reporter_id" UUID NOT NULL,
    "target_type" "report_target" NOT NULL,
    "target_id" UUID NOT NULL,
    "reason" "report_reason" NOT NULL,
    "note" TEXT,
    "evidence_keys" UUID[],
    "status" "report_status" NOT NULL DEFAULT 'open',
    "result" TEXT,
    "admin_note" TEXT,
    "agent_id" UUID,

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alerts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "type" "alert_type" NOT NULL,
    "inquiry_id" UUID,
    "property_id" UUID,
    "agent_id" UUID NOT NULL,
    "status" "alert_status" NOT NULL DEFAULT 'open',
    "note" TEXT,
    "result" TEXT,

    CONSTRAINT "alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "threads" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_message_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "threads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "thread_id" UUID NOT NULL,
    "sender_id" UUID NOT NULL,
    "type" "message_type" NOT NULL,
    "body" TEXT,
    "file_key" UUID,
    "read_at" TIMESTAMPTZ(3),

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "params" JSONB NOT NULL,
    "read_at" TIMESTAMPTZ(3),

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "favorites" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,

    CONSTRAINT "favorites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "translations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "target_type" TEXT NOT NULL,
    "target_id" UUID NOT NULL,
    "field" TEXT NOT NULL,
    "target_locale" TEXT NOT NULL,
    "source_hash" TEXT NOT NULL,
    "text" TEXT NOT NULL,

    CONSTRAINT "translations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updated_by" UUID,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_id" UUID,
    "action" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" UUID NOT NULL,
    "before" JSONB,
    "after" JSONB,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "owner_id" UUID NOT NULL,
    "purpose" "file_purpose" NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "complete" BOOLEAN NOT NULL DEFAULT false,
    "uploaded" BOOLEAN NOT NULL DEFAULT false,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_codes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "destination_hash" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "fail_count" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),

    CONSTRAINT "verification_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_id" UUID NOT NULL,
    "refresh_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "mfa" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "response" JSONB NOT NULL,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hosts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_id" UUID NOT NULL,
    "business_name" TEXT NOT NULL,
    "host_type" TEXT NOT NULL,
    "license_no" TEXT NOT NULL,
    "contact" TEXT NOT NULL,
    "status" "verify_status" NOT NULL DEFAULT 'pending',

    CONSTRAINT "hosts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stays" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "host_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "type" "stay_type" NOT NULL,
    "city" TEXT NOT NULL,
    "address_public" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "nightly_price" INTEGER NOT NULL,
    "monthly_price" INTEGER,
    "cleaning_fee" INTEGER NOT NULL,
    "total_rooms" INTEGER NOT NULL,
    "max_guests" INTEGER NOT NULL,
    "min_nights" INTEGER NOT NULL,
    "cancel_policy" TEXT NOT NULL,
    "instant_book" BOOLEAN NOT NULL,
    "amenities" TEXT[],
    "status" "property_status" NOT NULL DEFAULT 'draft',

    CONSTRAINT "stays_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stay_calendars" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "stay_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "price" INTEGER NOT NULL,
    "stock" INTEGER NOT NULL,

    CONSTRAINT "stay_calendars_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stay_orders" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "stay_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "check_in" DATE NOT NULL,
    "check_out" DATE NOT NULL,
    "rooms" INTEGER NOT NULL,
    "guests" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "check_in_code" TEXT NOT NULL,
    "status" "stay_order_status" NOT NULL DEFAULT 'pending',
    "guest_name" TEXT NOT NULL,
    "contact" TEXT NOT NULL,
    "guest_registration" JSONB,

    CONSTRAINT "stay_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_posts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "author_id" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',

    CONSTRAINT "community_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_id" UUID NOT NULL,
    "order_id" UUID,
    "amount" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'stub',

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cashbacks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_id" UUID NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',

    CONSTRAINT "cashbacks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "users_google_sub_key" ON "users"("google_sub");

-- CreateIndex
CREATE UNIQUE INDEX "user_contacts_user_id_method_key" ON "user_contacts"("user_id", "method");

-- CreateIndex
CREATE UNIQUE INDEX "agents_user_id_key" ON "agents"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "agents_license_no_key" ON "agents"("license_no");

-- CreateIndex
CREATE INDEX "schools_prefecture_type_idx" ON "schools"("prefecture", "type");

-- CreateIndex
CREATE INDEX "properties_agent_id_status_idx" ON "properties"("agent_id", "status");

-- CreateIndex
CREATE INDEX "properties_status_published_at_idx" ON "properties"("status", "published_at");

-- CreateIndex
CREATE INDEX "properties_tags_idx" ON "properties" USING GIN ("tags");

-- CreateIndex
CREATE UNIQUE INDEX "properties_id_agent_id_key" ON "properties"("id", "agent_id");

-- CreateIndex
CREATE INDEX "property_stations_station_id_idx" ON "property_stations"("station_id");

-- CreateIndex
CREATE UNIQUE INDEX "property_stations_property_id_station_id_line_key" ON "property_stations"("property_id", "station_id", "line");

-- CreateIndex
CREATE UNIQUE INDEX "property_photos_property_id_file_key_key" ON "property_photos"("property_id", "file_key");

-- CreateIndex
CREATE INDEX "cost_items_owner_type_owner_id_idx" ON "cost_items"("owner_type", "owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "property_views_property_id_visitor_key" ON "property_views"("property_id", "visitor");

-- CreateIndex
CREATE UNIQUE INDEX "inquiries_no_key" ON "inquiries"("no");

-- CreateIndex
CREATE UNIQUE INDEX "inquiries_thread_id_key" ON "inquiries"("thread_id");

-- CreateIndex
CREATE INDEX "inquiries_agent_id_created_at_idx" ON "inquiries"("agent_id", "created_at");

-- CreateIndex
CREATE INDEX "inquiries_student_id_created_at_idx" ON "inquiries"("student_id", "created_at");

-- CreateIndex
CREATE INDEX "inquiries_followup_sent_at_followup_due_at_idx" ON "inquiries"("followup_sent_at", "followup_due_at");

-- CreateIndex
CREATE UNIQUE INDEX "inquiry_claims_inquiry_id_key" ON "inquiry_claims"("inquiry_id");

-- CreateIndex
CREATE INDEX "viewings_agent_id_status_idx" ON "viewings"("agent_id", "status");

-- CreateIndex
CREATE INDEX "viewings_student_id_created_at_idx" ON "viewings"("student_id", "created_at");

-- CreateIndex
CREATE INDEX "contract_applications_agent_id_status_idx" ON "contract_applications"("agent_id", "status");

-- CreateIndex
CREATE INDEX "contract_applications_student_id_created_at_idx" ON "contract_applications"("student_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "contracts_application_id_key" ON "contracts"("application_id");

-- CreateIndex
CREATE UNIQUE INDEX "contract_files_contract_id_file_key_key" ON "contract_files"("contract_id", "file_key");

-- CreateIndex
CREATE UNIQUE INDEX "lease_photos_contract_id_file_key_key" ON "lease_photos"("contract_id", "file_key");

-- CreateIndex
CREATE INDEX "reviews_reviewee_id_revealed_at_idx" ON "reviews"("reviewee_id", "revealed_at");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_contract_id_reviewer_id_key" ON "reviews"("contract_id", "reviewer_id");

-- CreateIndex
CREATE UNIQUE INDEX "service_fees_inquiry_id_key" ON "service_fees"("inquiry_id");

-- CreateIndex
CREATE INDEX "service_fees_agent_id_month_idx" ON "service_fees"("agent_id", "month");

-- CreateIndex
CREATE INDEX "service_fees_agent_id_reversal_month_idx" ON "service_fees"("agent_id", "reversal_month");

-- CreateIndex
CREATE UNIQUE INDEX "agent_statements_agent_id_month_key" ON "agent_statements"("agent_id", "month");

-- CreateIndex
CREATE UNIQUE INDEX "statement_lines_statement_id_inquiry_id_kind_key" ON "statement_lines"("statement_id", "inquiry_id", "kind");

-- CreateIndex
CREATE INDEX "partner_agreements_agent_id_idx" ON "partner_agreements"("agent_id");

-- CreateIndex
CREATE INDEX "reports_reporter_id_created_at_idx" ON "reports"("reporter_id", "created_at");

-- CreateIndex
CREATE INDEX "reports_status_idx" ON "reports"("status");

-- CreateIndex
CREATE INDEX "alerts_agent_id_status_idx" ON "alerts"("agent_id", "status");

-- CreateIndex
CREATE INDEX "messages_thread_id_created_at_idx" ON "messages"("thread_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_created_at_idx" ON "notifications"("user_id", "read_at", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "favorites_user_id_property_id_key" ON "favorites"("user_id", "property_id");

-- CreateIndex
CREATE UNIQUE INDEX "translations_target_type_target_id_field_target_locale_sour_key" ON "translations"("target_type", "target_id", "field", "target_locale", "source_hash");

-- CreateIndex
CREATE UNIQUE INDEX "settings_key_key" ON "settings"("key");

-- CreateIndex
CREATE INDEX "audit_logs_target_type_target_id_idx" ON "audit_logs"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- CreateIndex
CREATE INDEX "assets_owner_id_idx" ON "assets"("owner_id");

-- CreateIndex
CREATE INDEX "verification_codes_destination_hash_created_at_idx" ON "verification_codes"("destination_hash", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_refresh_hash_key" ON "sessions"("refresh_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_keys_user_id_key_key" ON "idempotency_keys"("user_id", "key");

-- CreateIndex
CREATE UNIQUE INDEX "hosts_user_id_key" ON "hosts"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "stay_calendars_stay_id_date_key" ON "stay_calendars"("stay_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "stay_orders_check_in_code_key" ON "stay_orders"("check_in_code");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_contacts" ADD CONSTRAINT "user_contacts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agents" ADD CONSTRAINT "agents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schools" ADD CONSTRAINT "schools_nearest_station_id_fkey" FOREIGN KEY ("nearest_station_id") REFERENCES "stations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "properties" ADD CONSTRAINT "properties_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "properties" ADD CONSTRAINT "properties_first_school_id_fkey" FOREIGN KEY ("first_school_id") REFERENCES "schools"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_stations" ADD CONSTRAINT "property_stations_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_stations" ADD CONSTRAINT "property_stations_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "stations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_photos" ADD CONSTRAINT "property_photos_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_photos" ADD CONSTRAINT "property_photos_file_key_fkey" FOREIGN KEY ("file_key") REFERENCES "assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_views" ADD CONSTRAINT "property_views_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inquiries" ADD CONSTRAINT "inquiries_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inquiries" ADD CONSTRAINT "inquiries_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inquiries" ADD CONSTRAINT "inquiries_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inquiries" ADD CONSTRAINT "inquiries_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "threads"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inquiry_claims" ADD CONSTRAINT "inquiry_claims_inquiry_id_fkey" FOREIGN KEY ("inquiry_id") REFERENCES "inquiries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "viewings" ADD CONSTRAINT "viewings_inquiry_id_fkey" FOREIGN KEY ("inquiry_id") REFERENCES "inquiries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "viewings" ADD CONSTRAINT "viewings_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "viewings" ADD CONSTRAINT "viewings_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "viewings" ADD CONSTRAINT "viewings_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_applications" ADD CONSTRAINT "contract_applications_inquiry_id_fkey" FOREIGN KEY ("inquiry_id") REFERENCES "inquiries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_applications" ADD CONSTRAINT "contract_applications_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_applications" ADD CONSTRAINT "contract_applications_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_applications" ADD CONSTRAINT "contract_applications_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_applications" ADD CONSTRAINT "contract_applications_viewing_id_fkey" FOREIGN KEY ("viewing_id") REFERENCES "viewings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "contract_applications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_files" ADD CONSTRAINT "contract_files_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_files" ADD CONSTRAINT "contract_files_file_key_fkey" FOREIGN KEY ("file_key") REFERENCES "assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lease_photos" ADD CONSTRAINT "lease_photos_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lease_photos" ADD CONSTRAINT "lease_photos_file_key_fkey" FOREIGN KEY ("file_key") REFERENCES "assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_reviewee_id_fkey" FOREIGN KEY ("reviewee_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_fees" ADD CONSTRAINT "service_fees_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_fees" ADD CONSTRAINT "service_fees_inquiry_id_fkey" FOREIGN KEY ("inquiry_id") REFERENCES "inquiries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_fees" ADD CONSTRAINT "service_fees_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contracts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_statements" ADD CONSTRAINT "agent_statements_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "statement_lines" ADD CONSTRAINT "statement_lines_statement_id_fkey" FOREIGN KEY ("statement_id") REFERENCES "agent_statements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "statement_lines" ADD CONSTRAINT "statement_lines_inquiry_id_fkey" FOREIGN KEY ("inquiry_id") REFERENCES "inquiries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_agreements" ADD CONSTRAINT "partner_agreements_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_agreements" ADD CONSTRAINT "partner_agreements_file_key_fkey" FOREIGN KEY ("file_key") REFERENCES "assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_inquiry_id_fkey" FOREIGN KEY ("inquiry_id") REFERENCES "inquiries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "threads"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_file_key_fkey" FOREIGN KEY ("file_key") REFERENCES "assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hosts" ADD CONSTRAINT "hosts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stays" ADD CONSTRAINT "stays_host_id_fkey" FOREIGN KEY ("host_id") REFERENCES "hosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stay_calendars" ADD CONSTRAINT "stay_calendars_stay_id_fkey" FOREIGN KEY ("stay_id") REFERENCES "stays"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stay_orders" ADD CONSTRAINT "stay_orders_stay_id_fkey" FOREIGN KEY ("stay_id") REFERENCES "stays"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stay_orders" ADD CONSTRAINT "stay_orders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_posts" ADD CONSTRAINT "community_posts_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cashbacks" ADD CONSTRAINT "cashbacks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- PostgreSQL partial uniqueness is the final guard even across multiple API processes.
CREATE UNIQUE INDEX one_active_application_per_property ON contract_applications(property_id)
  WHERE status IN ('pending','approved');
CREATE UNIQUE INDEX one_active_inquiry_per_student ON inquiries(student_id, property_id)
  WHERE status IN ('new','contacted','viewing');
CREATE UNIQUE INDEX one_open_inquiry_alert ON alerts(inquiry_id,type)
  WHERE status='open' AND inquiry_id IS NOT NULL;
CREATE UNIQUE INDEX one_open_listing_alert ON alerts(property_id,type)
  WHERE status='open' AND inquiry_id IS NULL AND property_id IS NOT NULL;
ALTER TABLE properties ADD CONSTRAINT listing_limits CHECK
  (size_sqm BETWEEN 5 AND 300 AND rent >= 1000 AND mgmt_fee >= 0 AND
   total_floors > 0 AND floor <= total_floors AND cardinality(tags) BETWEEN 1 AND 8
   AND layout IN ('1R','1K','1DK','1LDK','2K','2DK','2LDK','3K','3DK','3LDK','other'));
ALTER TABLE agents ADD CONSTRAINT score_limits CHECK (credit_score BETWEEN 0 AND 100 AND rating BETWEEN 0 AND 5);
ALTER TABLE property_stations ADD CONSTRAINT walk_limits CHECK (walk_min BETWEEN 1 AND 60);
ALTER TABLE cost_items ADD CONSTRAINT cost_limits CHECK
 ((amount IS NOT NULL OR confirmed=false) AND amount>=0 AND months>=0 AND
  (code!='other' OR NULLIF(trim(label),'') IS NOT NULL));
ALTER TABLE inquiries ADD CONSTRAINT inquiry_listing_owner FOREIGN KEY (property_id,agent_id) REFERENCES properties (id,agent_id);
ALTER TABLE inquiries ADD CONSTRAINT same_inquiry UNIQUE(id,student_id,property_id,agent_id);
ALTER TABLE viewings ADD CONSTRAINT viewing_parties FOREIGN KEY(inquiry_id,student_id,property_id,agent_id) REFERENCES inquiries(id,student_id,property_id,agent_id);
ALTER TABLE contract_applications ADD CONSTRAINT application_parties FOREIGN KEY(inquiry_id,student_id,property_id,agent_id) REFERENCES inquiries(id,student_id,property_id,agent_id);
ALTER TABLE reviews ADD CONSTRAINT review_range CHECK(stars BETWEEN 1 AND 5);
ALTER TABLE service_fees ADD CONSTRAINT fee_limits CHECK(rate_bp BETWEEN 0 AND 10000 AND amount>=0 AND monthly_rent>=1000);
ALTER TABLE stay_calendars ADD CONSTRAINT valid_inventory CHECK(stock>=0 AND price>=0);
ALTER TABLE stay_orders ADD CONSTRAINT valid_booking CHECK(check_in<check_out AND rooms>0 AND guests>0);
ALTER TABLE messages ADD CONSTRAINT message_content CHECK((type='text' AND body IS NOT NULL AND file_key IS NULL) OR (type='image' AND body IS NULL AND file_key IS NOT NULL));
INSERT INTO settings(key,value) VALUES
 ('billing','{"enabled":false}'),('serviceFeeRateBp','0'),('followupDays','7'),
 ('features','{"community":false,"stays":false,"payment":false,"cashback":false}'),
 ('credit','{"base":60,"deal":2,"fiveStar":1,"fastReply":5,"report":-15,"bypass":-30}');
COMMIT;

