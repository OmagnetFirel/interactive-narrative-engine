-- Migration: convites sem prazo.
-- Um convite criado sem prazo (expires_at NULL) vale até a pessoa se cadastrar;
-- o uso único continua garantido por used_at.
ALTER TABLE user_invites ALTER COLUMN expires_at DROP NOT NULL;
