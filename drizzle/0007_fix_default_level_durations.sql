UPDATE level_configs
SET duration_days = CASE level
      WHEN 'KIDS' THEN 30
      WHEN 'A1' THEN 25
      WHEN 'A2' THEN 30
      WHEN 'B1' THEN 35
      WHEN 'B2' THEN 40
      WHEN 'C1' THEN 45
      WHEN 'C2' THEN 45
      WHEN 'MED' THEN 30
      ELSE duration_days
    END,
    grace_days = 0
WHERE duration_days = 60 AND grace_days = 7;
