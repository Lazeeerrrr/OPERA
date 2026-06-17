-- Заявки в CREATED с уже назначенной бригадой → перевести в ASSIGNED,
-- чтобы исполнители увидели их и смогли принять в работу.
UPDATE "Request"
SET "currentStateCode" = 'ASSIGNED'
WHERE "currentStateCode" = 'CREATED'
  AND "brigadeId" IS NOT NULL;

SELECT "currentStateCode", COUNT(*) AS cnt
FROM "Request"
GROUP BY "currentStateCode"
ORDER BY "currentStateCode";
