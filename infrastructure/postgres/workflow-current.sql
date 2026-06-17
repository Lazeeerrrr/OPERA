SELECT fs.code AS "from",
       wt."eventCode" AS event,
       ts.code AS "to"
FROM "WorkflowTransition" wt
JOIN "WorkflowState" fs ON fs.id = wt."fromStateId"
JOIN "WorkflowState" ts ON ts.id = wt."toStateId"
ORDER BY fs.code, wt."eventCode";
