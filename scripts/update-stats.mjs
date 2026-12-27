// Actualiza el bloque de estadísticas del README leyendo datos reales de GitHub.
// Requiere un token con acceso a las contribuciones del usuario (incluye privadas)
// expuesto en la variable de entorno GH_TOKEN.
import { readFile, writeFile } from "node:fs/promises";

const token = process.env.GH_TOKEN;
if (!token) {
  console.error("Falta la variable de entorno GH_TOKEN.");
  process.exit(1);
}

const ENDPOINT = "https://api.github.com/graphql";
const README_PATH = "README.md";

async function runGraphql(query, variables = {}) {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "profile-stats-updater",
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${await response.text()}`);
  }

  const payload = await response.json();
  if (payload.errors) {
    throw new Error(`GraphQL: ${JSON.stringify(payload.errors)}`);
  }
  return payload.data;
}

function buildStatsBlock({ contributions, privateContributions, pullRequests, repositories }) {
  const formatNumber = (value) => value.toLocaleString("es-CO");
  const updatedAt = new Intl.DateTimeFormat("es-CO", {
    month: "long",
    year: "numeric",
    timeZone: "America/Bogota",
  }).format(new Date());

  return `<!-- STATS:START -->
_Actualizado a ${updatedAt} (incluye actividad en repos privados)._

| Métrica | Total |
|---|---|
| Contribuciones (último año) | **${formatNumber(contributions)}** (${formatNumber(privateContributions)} en repos privados) |
| Pull Requests | **${formatNumber(pullRequests)}** |
| Repositorios | **${formatNumber(repositories)}** |
<!-- STATS:END -->`;
}

async function main() {
  const summary = await runGraphql(`
    query {
      viewer {
        contributionsCollection {
          restrictedContributionsCount
          contributionCalendar { totalContributions }
        }
        pullRequests { totalCount }
        repositories(ownerAffiliations: OWNER, isFork: false) { totalCount }
      }
    }
  `);

  const statsBlock = buildStatsBlock({
    contributions: summary.viewer.contributionsCollection.contributionCalendar.totalContributions,
    privateContributions: summary.viewer.contributionsCollection.restrictedContributionsCount,
    pullRequests: summary.viewer.pullRequests.totalCount,
    repositories: summary.viewer.repositories.totalCount,
  });

  const readme = await readFile(README_PATH, "utf8");
  const markers = /<!-- STATS:START -->[\s\S]*<!-- STATS:END -->/;
  if (!markers.test(readme)) {
    console.error("No se encontraron los marcadores STATS:START/STATS:END en el README.");
    process.exit(1);
  }

  const updatedReadme = readme.replace(markers, statsBlock);
  if (updatedReadme === readme) {
    console.log("Las estadísticas ya estaban al día. Sin cambios.");
    return;
  }

  await writeFile(README_PATH, updatedReadme);
  console.log("README actualizado con las estadísticas más recientes.");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
