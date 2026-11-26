ALTER TYPE "public"."message_kind" ADD VALUE 'image' BEFORE 'media';--> statement-breakpoint
ALTER TYPE "public"."message_kind" ADD VALUE 'pdf' BEFORE 'media';--> statement-breakpoint
CREATE TABLE "branch_aliases" (
	"id" serial PRIMARY KEY NOT NULL,
	"branch_id" integer NOT NULL,
	"alias" text NOT NULL,
	CONSTRAINT "branch_aliases_branchId_alias_unique" UNIQUE("branch_id","alias")
);
--> statement-breakpoint
CREATE TABLE "branches" (
	"id" serial PRIMARY KEY NOT NULL,
	"buyer_id" integer NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "branches_buyerId_name_unique" UNIQUE("buyer_id","name")
);
--> statement-breakpoint
CREATE TABLE "message_media" (
	"id" serial PRIMARY KEY NOT NULL,
	"message_id" integer NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "message_media_messageId_unique" UNIQUE("message_id")
);
--> statement-breakpoint
ALTER TABLE "orders" DROP CONSTRAINT "orders_batchId_buyerId_unique";--> statement-breakpoint
ALTER TABLE "order_items" ALTER COLUMN "unit" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."unit";--> statement-breakpoint
CREATE TYPE "public"."unit" AS ENUM('lb', 'kg', 'unit', 'bunch', 'tray', 'carton', 'crate', 'bag', 'dozen');--> statement-breakpoint
ALTER TABLE "order_items" ALTER COLUMN "unit" SET DATA TYPE "public"."unit" USING "unit"::"public"."unit";--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "branch_id" integer;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "branch_label" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "notes" text;--> statement-breakpoint
ALTER TABLE "branch_aliases" ADD CONSTRAINT "branch_aliases_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "branches" ADD CONSTRAINT "branches_buyer_id_buyers_id_fk" FOREIGN KEY ("buyer_id") REFERENCES "public"."buyers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_media" ADD CONSTRAINT "message_media_message_id_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."messages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_batchId_buyerId_branchId_unique" UNIQUE("batch_id","buyer_id","branch_id");