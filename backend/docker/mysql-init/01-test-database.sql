-- Runs once, when the MySQL container first creates its data volume.
-- The test suite uses its own database so it never touches development data.
CREATE DATABASE IF NOT EXISTS havenora_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
GRANT ALL PRIVILEGES ON havenora_test.* TO 'havenora'@'%';
