# Reiseplaner · MVP

Gruppenreisen mit getrennten Benutzerkonten und Personen, reisebezogenen Rollen und individueller Teilnahmezeit. React + TypeScript, Azure Static Web Apps (managed Functions) und Azure SQL. Lokal läuft die API mit SQLite und einem *nur lokal* verfügbaren Test-Login.

## Umfang von Version 0.1

- Microsoft-Anmeldung via Azure Static Web Apps vorbereitet; Google- und Apple-Anmeldung benötigen **Custom Auth im Standard-Plan** und separate Provider-Registrierungen. Der Google-Button bleibt bis zur Einrichtung (`VITE_GOOGLE_AUTH_ENABLED=true` beim Build) ausgeblendet; Apple folgt später.
- Meine Reisen, Reise erstellen, Reisedetails ansehen.
- Personen **ohne Login** erfassen; individuelle Teilnahmedaten pflegen.
- Rollen pro Reise: Admin verwaltet Reise/Teilnehmer/Rollen; Teilnehmer dürfen nur lesen.
- Der Ersteller ist automatisch Admin. Andere angemeldete Konten erhalten **keinen** Reisezugriff ohne eine sichere Verknüpfung mit einer Person.
- SQL-Datenmodell für Flüge/Flugpassagiere und Hotels/Aufenthalte ist bereits enthalten. Eingabe und Zeitachse folgen in Phase 2/3.

> **Wichtig:** Der Authentifizierungs- und Rollencheck findet auf dem Server statt, nicht bloss in der Oberfläche. Eine sichere Einladungs- bzw. Verknüpfungsfunktion für weitere Konten fehlt im MVP noch. Teilnehmer mit Login können daher erst in einer späteren Ausbaustufe zu bestehenden Reisen eingeladen werden. Ebenso sind eigene Flug-/Hotel-Änderungen für Teilnehmer erst möglich, sobald diese Funktionen implementiert sind.

## Lokal starten

Voraussetzung: Node.js 22+ (empfohlen 24), npm.

```sh
cd api && npm install && npm run dev   # Terminal 1: API auf http://127.0.0.1:7071
cd web && npm install && npm run dev   # Terminal 2: UI auf http://127.0.0.1:5173
```

Die lokale API verwendet `api/.local/reiseplaner.db` und erlaubt **ausschliesslich im lokalen Entwicklungsserver** die Testidentitäten `daniel` und `rainer` (Umschalter oben im UI). Die Testidentitäten sind kein produktiver Login. Die lokale Testidentität darf keinesfalls für eine produktive Bereitstellung benutzt werden. Die Azure-Functions-Integration nutzt ausschliesslich den echten Static-Web-Apps-Login; die Anwendung darf kein öffentliches, anonym beschreibbares API besitzen.

Tests: `cd api && npm test`; Frontend: `cd web && npm run build`.

## Azure + GitHub veröffentlichen

1. Neues **privates GitHub-Repository** erstellen und den Inhalt dieses Ordners hochladen (`git remote add origin <GITHUB-REPOSITORY-URL>; git push -u origin main`). Im vorliegenden Arbeitsbereich sind weder GitHub- noch Azure-Credentials vorhanden; Repository und produktive URL wurden deshalb **nicht** erstellt.
2. Azure SQL Database erstellen, `api/sql/azure.sql` ausführen, eine SQL-Anmeldung mit DML-Berechtigung konfigurieren. Datenbank-Firewall und Connectivity zur Azure Functions-Umgebung beachten. Den Connection String als `SQL_CONNECTION_STRING` in der Static Web App / Functions Konfiguration hinterlegen (nicht im GitHub-Repository).
3. Azure Static Web App mit GitHub verbinden: App-Ordner `web`, API-Ordner `api`, Output `dist`. Managed Functions (Node.js) einschalten; Produktionsumgebung. Beim Erstellen der Static Web App wird ein Deployment-Token bereitgestellt. In GitHub als Secret `AZURE_STATIC_WEB_APPS_API_TOKEN` setzen.
4. Microsoft-Login über den vorkonfigurierten Azure-Static-Web-Apps-Provider (`/.auth/login/aad`) aktivieren. **Google ist nicht vorkonfiguriert**: hierfür Azure Static Web Apps Standard, Provider-Credentials und ein `auth.identityProviders`-Block in `web/public/staticwebapp.config.json` erforderlich. Dabei werden die vorkonfigurierten Anbieter deaktiviert; Microsoft muss ebenfalls explizit als Custom Provider eingerichtet werden. Erst dann `VITE_GOOGLE_AUTH_ENABLED=true` beim Frontend-Build setzen. Apple ist gleichfalls eine spätere Custom-Provider-Konfiguration. In Azure die Function App Settings `SQL_CONNECTION_STRING` setzen. Keine Benutzer registrieren, bevor die Datenbank konfiguriert ist.
5. GitHub Actions Workflow `.github/workflows/azure-static-web-apps.yml` deployed bei Push auf `main`. `web/public/staticwebapp.config.json` sperrt `/api/*` für nicht authentifizierte Besucher; die API prüft zusätzliche Rollen selbst.

### Technische Details

- `api/src/router.js`: API-Anwendungslogik und RBAC; `api/src/identity.js`: Microsoft Static Web Apps Claims.
- `api/src/storage.js`: Azure SQL bzw. lokale SQLite-Speicherung.
- `api/sql/azure.sql`: vollständiges SQL Server Datenmodell inkl. Flug- und Unterkunftstabellen.
- `api/src/functions.js`: Azure Functions v4 Adapter.
- `api/src/dev-server.js`: rein lokaler HTTP-Adapter.
- `web/src`: React-UI und Styles, API-Typen.

Backend-Endpunkte: `GET /api/me`, `GET /api/trips`, `POST /api/trips`, `GET /api/trips/:id`, `PATCH/DELETE /api/trips/:id`, `GET/POST /api/trips/:id/participants`, `PATCH/DELETE /api/trips/:id/participants/:participantId`.

### Sicherheitsgrenzen und nächste Etappen

- Keine ungeschützten öffentlichen Reisedaten. Daten werden pro Query auf Reisemitgliedschaft geprüft; Änderungen nur durch Administratoren.
- Für Personen ohne Login verwaltet ein Administrator die Daten. Das automatische Zusammenführen von Login-Identitäten mit Personen anhand von E-Mail/Name ist **bewusst verboten**.
- Produktiver Freigabeprozess benötigt ein einmaliges Einladungstoken, zeitlich befristet und an die bestätigte Identität gebunden, bevor andere Accounts Reisezugriff erhalten.
- Datenbank-Migrationen und automatisierte Backups für den produktiven Betrieb einplanen; Zeitzonen für Flüge separat je Flughafen speichern; Hotels als personenspezifische Aufenthalte, Flugsegmente separat von Passagierzuordnung.
- Google-/Apple-Login und Multi-Provider-Kontoverknüpfung prüfen. Keine Auth-Anmeldedaten im Client oder Repo hinterlegen.

## Lizenz

Privater Projektstart. Eine Lizenz ist noch festzulegen.
