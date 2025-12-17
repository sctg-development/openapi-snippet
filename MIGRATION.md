# Migration vers v1.0.0

## Changements principaux

La version 1.0.0 de `@sctg/openapi-snippet` a été refactorisée pour une meilleure utilisation :

### ✅ Avant (v0.15.0)
```javascript
import '@sctg/openapi-snippet/dist/openapisnippet.js';
const snippets = (window as any).OpenAPISnippets.getEndpointSnippets(data, path, method, targets);
```

### ✅ Après (v1.0.0)
```typescript
import { getEndpointSnippets } from '@sctg/openapi-snippet';
const snippets = getEndpointSnippets(data, path, method, targets);
```

## Améliorations

1. **TypeScript natif** - Le module est écrit en TypeScript pur avec types générés automatiquement
2. **Exports corrects** - Les exports ES6 sont correctement configurés dans `package.json`
3. **Pas de build dans les projets consommateurs** - Plus besoin de faire `npm run build` ou d'accéder à `node_modules`
4. **Utilisation directe** - Simple import des fonctions nécessaires

## Structure du projet

```
src/
├── index.ts           # Point d'entrée principal
└── openapi-to-har.ts  # Conversion OpenAPI vers HAR

dist/
├── index.js           # ES Module compilé
├── index.d.ts         # Fichier de types TypeScript
├── openapi-to-har.js
├── openapi-to-har.d.ts
├── openapisnippet.js      # UMD pour le navigateur (non-minifié)
└── openapisnippet.min.js  # UMD pour le navigateur (minifié)
```

## Utilisation en Node.js

```typescript
import { getSnippets, getEndpointSnippets } from '@sctg/openapi-snippet';

// Obtenir tous les snippets
const allSnippets = getSnippets(openApiDocument, ['shell_curl', 'javascript_fetch']);

// Obtenir les snippets pour un endpoint spécifique
const endpointSnippets = getEndpointSnippets(
  openApiDocument, 
  '/pets', 
  'get', 
  ['shell_curl', 'javascript_fetch']
);
```

## Utilisation en navigateur

Pour le navigateur, incluez le fichier UMD et utilisez la variable globale `OpenAPISnippets` :

```html
<script src="node_modules/@sctg/openapi-snippet/dist/openapisnippet.min.js"></script>
<script>
  const snippets = OpenAPISnippets.getEndpointSnippets(data, path, method, targets);
</script>
```

## Types TypeScript

Les types sont inclus automatiquement :

```typescript
interface SnippetItem {
  id: string;
  mimeType?: string;
  title: string;
  content: string;
}

interface EndpointSnippetResult {
  method: string;
  url: string;
  description?: string;
  resource?: string;
  snippets: SnippetItem[];
}

function getEndpointSnippets(
  openApi: any,
  path: string,
  method: string,
  targets: string[],
  values?: Record<string, any>
): EndpointSnippetResult;

function getSnippets(
  openApi: any,
  targets: string[]
): EndpointSnippetResult[];
```

## Build

```bash
npm install
npm run build
```

## Tests

```bash
npm test
```
