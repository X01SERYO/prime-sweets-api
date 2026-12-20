import { MigrationInterface, QueryRunner } from 'typeorm';

export class NormalizeSessions1760000000033 implements MigrationInterface {
  name = 'NormalizeSessions1760000000033';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "sessions" DROP COLUMN "email"`);
    await queryRunner.query(`ALTER TABLE "sessions" DROP COLUMN "display_name"`);
    await queryRunner.query(`ALTER TABLE "sessions" DROP CONSTRAINT "FK_sessions_user"`);
    await queryRunner.query(`
      ALTER TABLE "sessions"
      ADD CONSTRAINT "FK_sessions_user"
      FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "sessions" DROP CONSTRAINT "FK_sessions_user"`);
    await queryRunner.query(`
      ALTER TABLE "sessions"
      ADD CONSTRAINT "FK_sessions_user"
      FOREIGN KEY ("user_id") REFERENCES "users"("id")
    `);
    await queryRunner.query(`ALTER TABLE "sessions" ADD "email" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "sessions" ADD "display_name" character varying(255)`);
    await queryRunner.query(`
      UPDATE "sessions" AS session
      SET "email" = account.email,
          "display_name" = account.display_name
      FROM "users" AS account
      WHERE account.id = session.user_id
    `);
    await queryRunner.query(`ALTER TABLE "sessions" ALTER COLUMN "email" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "sessions" ALTER COLUMN "display_name" SET NOT NULL`);
  }
}
