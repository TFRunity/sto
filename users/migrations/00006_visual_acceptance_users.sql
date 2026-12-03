-- Учётки локальной визуальной приёмки. Меняем только сотрудников из seed.
-- +goose Up
UPDATE users
SET password_hash = '$2a$12$qlzUws2eVvpk3qj7C/EWCOd62QwmRm5EWs.2NmhcUeHOf8VezEVX.',
    updated_at = now()
WHERE id = '00000000-0000-4000-8000-000000000001'
  AND role = 'engineer'
  AND deleted_at IS NULL;

UPDATE users
SET password_hash = '$2a$12$O32IBA7kKHrkVMAyVxnxf.yfTGCOw.RnI8wPLxzues5LzTGia0OxS',
    updated_at = now()
WHERE id = '00000000-0000-4000-8000-000000000002'
  AND role = 'director'
  AND deleted_at IS NULL;

INSERT INTO users (id, name, phone, password_hash, role)
VALUES (
    '00000000-0000-4000-8000-000000000003',
    'Клиент для приёмки',
    '+70000000003',
    '$2a$12$DP34rtL0INKsC91E.EE3Suyjrc5feycpoTime31W.i3Fud/Ti.xEK',
    'client'
);
