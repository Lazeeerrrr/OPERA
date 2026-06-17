# Документация OPERA

Этот каталог содержит полный комплект проектной документации, оформленный
в соответствии с требованиями ГОСТ 34, ГОСТ 19, ГОСТ Р 56939-2016 и
рекомендациями ФЗ-152.

| №   | Документ                                                       | Стандарт            |
| --- | -------------------------------------------------------------- | ------------------- |
| 01  | [Техническое задание (ТЗ)](./01-tz-gost-34.md)                 | ГОСТ 34.602         |
| 02  | [Архитектурный документ](./02-architecture.md)                 | ISO/IEC/IEEE 42010  |
| 03  | [Руководство администратора](./03-admin-guide.md)              | ГОСТ 19.503         |
| 04  | [Руководство пользователя](./04-user-guide.md)                 | ГОСТ 19.505         |
| 05  | [Исследование предметной области](./05-domain-research.md)     | —                   |
| 06  | [Анализ аналогов и конкурентные преимущества](./06-competitive-analysis.md) | —    |
| 07  | [Информационная безопасность](./07-security.md)                | ГОСТ Р 56939, ФЗ-152|
| 08  | [ER-модель данных](./08-er-model.md)                           | ГОСТ 19.701         |
| 09  | [BPMN-модель бизнес-процессов](./09-bpmn-processes.md)         | BPMN 2.0            |
| 10  | [UML-диаграммы](./10-uml-diagrams.md)                          | UML 2.5             |
| 11  | [Конечные автоматы (state machines)](./11-state-machines.md)   | —                   |
| 12  | [OpenAPI 3.1 спецификация](./12-api-openapi.yaml)              | OpenAPI 3.1         |
| 13  | [Развёртывание (deployment)](./13-deployment.md)               | —                   |
| 14  | [Стратегия тестирования](./14-testing-strategy.md)             | ISO/IEC 29119       |
| 15  | [CI/CD](./15-cicd.md)                                          | —                   |

## Структура диаграмм

Каталог [`diagrams/`](./diagrams/) содержит исходные тексты mermaid/PlantUML/BPMN.
Для рендеринга в PNG/SVG используйте:

```bash
# mermaid
npx -y @mermaid-js/mermaid-cli -i diagrams/sequence-create-request.mmd -o diagrams/sequence-create-request.png

# plantuml
plantuml diagrams/uml-class-bounded-contexts.puml
```
