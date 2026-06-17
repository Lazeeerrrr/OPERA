SELECT id, code, name, ST_AsGeoJSON(area::geometry) as geojson FROM "GeoZone" LIMIT 3;
