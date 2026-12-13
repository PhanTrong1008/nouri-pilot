CREATE TABLE "app"."body_measurements" (
	"user_id" uuid NOT NULL,
	"measured_on" date NOT NULL,
	"weight_kg" numeric(5, 2),
	"height_cm" numeric(5, 2),
	"body_fat_percent" numeric(5, 2),
	"bust_cm" numeric(5, 2),
	"waist_cm" numeric(5, 2),
	"hips_cm" numeric(5, 2),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "body_measurements_pkey" PRIMARY KEY("user_id","measured_on"),
	CONSTRAINT "body_measurements_values_positive_check" CHECK ("app"."body_measurements"."weight_kg" > 0 AND "app"."body_measurements"."height_cm" > 0 AND "app"."body_measurements"."body_fat_percent" > 0 AND "app"."body_measurements"."bust_cm" > 0 AND "app"."body_measurements"."waist_cm" > 0 AND "app"."body_measurements"."hips_cm" > 0),
	CONSTRAINT "body_measurements_any_value_check" CHECK (num_nonnulls("app"."body_measurements"."weight_kg", "app"."body_measurements"."height_cm", "app"."body_measurements"."body_fat_percent", "app"."body_measurements"."bust_cm", "app"."body_measurements"."waist_cm", "app"."body_measurements"."hips_cm") > 0)
);
--> statement-breakpoint
ALTER TABLE "app"."body_measurements" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "app"."user_profiles" ADD COLUMN "energy_goal_kcal" integer;--> statement-breakpoint
ALTER TABLE "app"."user_profiles" ADD COLUMN "protein_goal_g" integer;--> statement-breakpoint
ALTER TABLE "app"."user_profiles" ADD COLUMN "carbohydrate_goal_g" integer;--> statement-breakpoint
ALTER TABLE "app"."user_profiles" ADD COLUMN "fat_goal_g" integer;--> statement-breakpoint
ALTER TABLE "app"."user_profiles" ADD COLUMN "weight_goal_kg" numeric(5, 2);--> statement-breakpoint
ALTER TABLE "app"."body_measurements" ADD CONSTRAINT "body_measurements_user_id_user_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."user_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."user_profiles" ADD CONSTRAINT "user_profiles_goals_positive_check" CHECK ("app"."user_profiles"."energy_goal_kcal" > 0 AND "app"."user_profiles"."protein_goal_g" > 0 AND "app"."user_profiles"."carbohydrate_goal_g" > 0 AND "app"."user_profiles"."fat_goal_g" > 0 AND "app"."user_profiles"."weight_goal_kg" > 0);