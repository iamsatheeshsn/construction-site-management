-- The PIN is kept as a plain number, by the owner's decision. The first one is temporary: it must be replaced at the first login.
-- A scrambled PIN cannot be turned back, so existing accounts need a temporary PIN: npm run owner -- pin <phone number>
ALTER TABLE `users` DROP COLUMN `pinHash`,
    ADD COLUMN `pin` VARCHAR(4) NULL AFTER `phone`,
    ADD COLUMN `pinTemporary` BOOLEAN NOT NULL DEFAULT true AFTER `pin`;
