CREATE SCHEMA "app";
--> statement-breakpoint
CREATE TYPE "app"."food_source" AS ENUM('usda', 'open_food_facts', 'custom');--> statement-breakpoint
CREATE TYPE "app"."meal_type" AS ENUM('breakfast', 'lunch', 'dinner', 'snack');--> statement-breakpoint
CREATE TYPE "app"."nutrient_basis_unit" AS ENUM('g', 'ml', 'serving');--> statement-breakpoint
CREATE TYPE "app"."nutrition_source" AS ENUM('catalog', 'user_entered', 'estimated');--> statement-breakpoint
CREATE TABLE "app"."foods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" "app"."food_source" NOT NULL,
	"external_id" text,
	"owner_user_id" uuid,
	"name" text NOT NULL,
	"brand" text,
	"preparation" text,
	"basis_amount" numeric(10, 3) NOT NULL,
	"basis_unit" "app"."nutrient_basis_unit" NOT NULL,
	"energy_kcal" numeric(9, 2),
	"protein_g" numeric(9, 3),
	"carbohydrate_g" numeric(9, 3),
	"fat_g" numeric(9, 3),
	"reference_amount" numeric(10, 3) NOT NULL,
	"reference_unit" text NOT NULL,
	"serving_amount" numeric(10, 3),
	"serving_unit" text,
	"serving_gram_weight" numeric(10, 3),
	"serving_label" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "foods_source_external_id_key" UNIQUE("source","external_id"),
	CONSTRAINT "foods_custom_owner_check" CHECK (("app"."foods"."source" = 'custom') = ("app"."foods"."owner_user_id" IS NOT NULL)),
	CONSTRAINT "foods_external_id_check" CHECK (("app"."foods"."source" = 'custom') = ("app"."foods"."external_id" IS NULL)),
	CONSTRAINT "foods_amounts_positive_check" CHECK ("app"."foods"."basis_amount" > 0 AND "app"."foods"."reference_amount" > 0 AND "app"."foods"."serving_amount" > 0 AND "app"."foods"."serving_gram_weight" > 0),
	CONSTRAINT "foods_nutrients_non_negative_check" CHECK ("app"."foods"."energy_kcal" >= 0 AND "app"."foods"."protein_g" >= 0 AND "app"."foods"."carbohydrate_g" >= 0 AND "app"."foods"."fat_g" >= 0)
);
--> statement-breakpoint
ALTER TABLE "app"."foods" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "app"."meal_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"meal_id" uuid NOT NULL,
	"food_id" uuid,
	"description" text NOT NULL,
	"quantity" numeric(10, 3) NOT NULL,
	"unit" text NOT NULL,
	"gram_weight" numeric(10, 3),
	"energy_kcal" numeric(9, 2),
	"protein_g" numeric(9, 3),
	"carbohydrate_g" numeric(9, 3),
	"fat_g" numeric(9, 3),
	"nutrition_source" "app"."nutrition_source" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meal_items_amounts_positive_check" CHECK ("app"."meal_items"."quantity" > 0 AND "app"."meal_items"."gram_weight" > 0),
	CONSTRAINT "meal_items_nutrients_non_negative_check" CHECK ("app"."meal_items"."energy_kcal" >= 0 AND "app"."meal_items"."protein_g" >= 0 AND "app"."meal_items"."carbohydrate_g" >= 0 AND "app"."meal_items"."fat_g" >= 0)
);
--> statement-breakpoint
ALTER TABLE "app"."meal_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "app"."meals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"meal_type" "app"."meal_type" NOT NULL,
	"eaten_at" timestamp with time zone NOT NULL,
	"timezone" text NOT NULL,
	"local_date" date GENERATED ALWAYS AS ((eaten_at AT TIME ZONE timezone)::date) STORED NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."meals" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "app"."user_profiles" (
	"id" uuid PRIMARY KEY NOT NULL,
	"display_name" text,
	"timezone" text DEFAULT 'UTC' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."user_profiles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "app"."foods" ADD CONSTRAINT "foods_owner_user_id_user_profiles_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "app"."user_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."meal_items" ADD CONSTRAINT "meal_items_meal_id_meals_id_fk" FOREIGN KEY ("meal_id") REFERENCES "app"."meals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."meal_items" ADD CONSTRAINT "meal_items_food_id_foods_id_fk" FOREIGN KEY ("food_id") REFERENCES "app"."foods"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."meals" ADD CONSTRAINT "meals_user_id_user_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."user_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."user_profiles" ADD CONSTRAINT "user_profiles_id_users_id_fk" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "foods_owner_user_id_idx" ON "app"."foods" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "meal_items_meal_id_idx" ON "app"."meal_items" USING btree ("meal_id");--> statement-breakpoint
CREATE INDEX "meal_items_food_id_idx" ON "app"."meal_items" USING btree ("food_id");--> statement-breakpoint
CREATE INDEX "meals_user_id_local_date_idx" ON "app"."meals" USING btree ("user_id","local_date");