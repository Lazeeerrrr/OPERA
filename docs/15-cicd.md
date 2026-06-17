# 15. CI/CD

## 1. Стратегия

- **Trunk-based development** + короткоживущие feature-branch.
- **Conventional Commits** (`feat:`, `fix:`, `chore:`...).
- **Semantic versioning** + автоматический changelog.
- **GitFlow в release-режиме** только при необходимости.

## 2. CI (`.github/workflows/ci.yml`)

Стадии при каждом push / PR:

```mermaid
flowchart LR
    A[checkout] --> B[pnpm install]
    B --> C[lint]
    B --> D[type-check]
    C --> E[unit-tests]
    D --> E
    E --> F[integration-tests]
    F --> G[audit + sast]
    G --> H[build images]
    H --> I[trivy scan]
    I --> J[push registry]
    J --> K[notify Telegram/Slack]
```

## 3. CD (Continuous Delivery)

- **staging:** автодеплой на каждый merge в `main`.
- **production:** ручное одобрение (GitHub Environment Protection).

```mermaid
flowchart LR
    main[merge to main] --> ci[CI passed]
    ci --> stage[deploy to staging]
    stage --> smoke[smoke tests]
    smoke --> approval{Manual approval}
    approval -->|approve| prod[rolling deploy prod]
    approval -->|reject| done
```

## 4. Артефакты

- Backend image: `ghcr.io/example/opera/backend:<sha>` и `:1.0.0`.
- Frontend image: `ghcr.io/example/opera/frontend:<sha>` и `:1.0.0`.
- SBOM: CycloneDX, прикреплён к release.
- OpenAPI: `openapi.json` (генерируется из NestJS Swagger), прикреплён к release.

## 5. Релиз-чек-лист

- [ ] Все CI зелёные.
- [ ] Покрытие тестами не упало > 2 %.
- [ ] Уязвимости HIGH/CRITICAL — отсутствуют.
- [ ] CHANGELOG.md обновлён.
- [ ] Версия в `package.json` и тегах git совпадает.
- [ ] DB-миграции протестированы на staging.
- [ ] Документация пересобрана.
- [ ] Уведомление команд эксплуатации отправлено.

## 6. Rollback

- **k8s:** `kubectl rollout undo deployment/opera-backend`.
- **DB-миграции:** Prisma `migrate resolve --rolled-back` + manual reverse-script.
- **Releases:** GitHub release marked as draft / deleted.
