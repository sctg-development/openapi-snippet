/**
 * Translates given OpenAPI document to an array of HTTP Archive (HAR) 1.2 Request Object.
 * See more:
 *  - http://swagger.io/specification/
 *  - http://www.softwareishard.com/blog/har-12-spec/#request
 *
 * Example HAR Request Object:
 * "request": {
 *   "method": "GET",
 *   "url": "http://www.example.com/path/?param=value",
 *   "httpVersion": "HTTP/1.1",
 *   "cookies": [],
 *   "headers": [],
 *   "queryString" : [],
 *   "postData" : {},
 *   "headersSize" : 150,
 *   "bodySize" : 0,
 *   "comment" : ""
 * }
 */
import { sample as _sample } from 'openapi-sampler';

interface HarParameterObject {
    name: string;
    value: string;
}

interface HarPostData {
    mimeType: string;
    text?: string;
    params?: HarParameterObject[];
}

interface HarRequest {
    method: string;
    url: string;
    httpVersion: string;
    cookies: any[];
    headers: HarParameterObject[];
    queryString: HarParameterObject[];
    postData?: HarPostData;
    headersSize: number;
    bodySize: number;
    comment?: string;
}

interface EndpointHarInfo {
    method: string;
    url: string;
    description: string;
    hars: HarRequest[];
}

const createHar = function (
    openApi: any,
    path: string,
    method: string,
    queryParamValues?: Record<string, any>
): HarRequest[] {
    // if the operational parameter is not provided, set it to empty object
    if (typeof queryParamValues === 'undefined') {
        queryParamValues = {};
    }

    const baseUrl = getBaseUrl(openApi, path, method);

    const baseHar: HarRequest = {
        method: method.toUpperCase(),
        url: baseUrl + getFullPath(openApi, path, method),
        headers: getHeadersArray(openApi, path, method),
        queryString: getQueryStrings(openApi, path, method, queryParamValues),
        httpVersion: 'HTTP/1.1',
        cookies: getCookies(openApi, path, method),
        headersSize: 0,
        bodySize: 0,
    };

    let hars: HarRequest[] = [];

    // get payload data, if available:
    const postDatas = getPayloads(openApi, path, method);

    // For each postData create a snippet
    if (postDatas.length > 0) {
        for (let i in postDatas) {
            const postData = postDatas[i];
            const copiedHar = JSON.parse(JSON.stringify(baseHar));
            copiedHar.postData = postData;
            copiedHar.comment = postData.mimeType;
            copiedHar.headers.push({
                name: 'content-type',
                value: postData.mimeType,
            });
            hars.push(copiedHar);
        }
    } else {
        hars = [baseHar];
    }

    return hars;
};

/**
 * Tests `value` to see if it is a primitive.
 */
const isPrimitive = function (value: any): boolean {
    if (value === null) return true;
    const valueType = typeof value;
    if (valueType === 'function' || valueType === 'object') return false;
    return true;
};

/**
 * Returns a string that is used as a prefix before a value in a path parameter
 */
const getPrefix = function (style?: string): string {
    if (style === 'label') {
        return '.';
    }
    if (style === 'matrix') {
        return ';';
    }
    return '';
};

/**
 * Returns the separator character used between elements of a path parameter
 */
const getSeparator = function (style?: string): string {
    if (style === 'label') return '.';
    if (style === 'matrix') return ';';
    return ',';
};

/**
 * Returns a "parameter identifier" used in matrix style path parameters.
 */
const getParamId = function (style?: string, name?: string): string {
    if (style === 'matrix') return `${name}=`;
    return '';
};

/**
 * Returns the default style for the location per OpenAPI 3.0.3 spec
 */
const getDefaultStyleForLocation = function (location: string): string {
    if (location === 'path' || location === 'header') {
        return 'simple';
    } else if (location === 'query' || location === 'cookie') {
        return 'form';
    }
    return 'simple';
};

/**
 * Returns the default value of explode for the given style per OpenAPI 3.0.3 spec
 */
const getDefaultExplodeForStyle = function (style: string): boolean {
    return style === 'form';
};

/**
 * Returns the correct array element separator for unexploded query parameters
 */
const getArrayElementSeparator = function (style?: string): string {
    let separator = ',';
    if (style === 'spaceDelimited') {
        separator = ' ';
    } else if (style === 'pipeDelimited') {
        separator = '|';
    }
    return separator;
};

/**
 * Returns a string representation of `obj`.
 */
const objectJoin = function (
    obj: Record<string, any>,
    keyValueSeparator: string = ',',
    pairSeparator: string = ','
): string {
    return Object.entries(obj)
        .map(([k, v]) => `${k}${keyValueSeparator}${v}`)
        .join(pairSeparator);
};

/**
 * Returns an array of HAR parameter objects for the specified parameter and value.
 */
export const createHarParameterObjects = function (
    { name, in: location, style, explode }: any,
    value: any
): HarParameterObject[] {
    if (!name || !location || typeof value === 'undefined') {
        throw 'Required parameters missing';
    }

    const prefix = getPrefix(style);
    const paramId = getParamId(style, name);

    if (isPrimitive(value)) {
        return [{ name, value: prefix + paramId + value }];
    }

    const objects: HarParameterObject[] = [];
    let resolvedStyle = style || getDefaultStyleForLocation(location);
    let resolvedExplode = explode || getDefaultExplodeForStyle(resolvedStyle);

    if (location === 'query' || location === 'cookie') {
        const separator = getArrayElementSeparator(resolvedStyle);
        if (Array.isArray(value)) {
            if (resolvedExplode) {
                objects.push(
                    ...value.map((entry) => {
                        return { name, value: entry + '' };
                    })
                );
            } else {
                objects.push({ name, value: value.join(separator) });
            }
        } else if (value && typeof value === 'object') {
            if (resolvedStyle === 'deepObject') {
                objects.push(
                    ...Object.entries(value).map(([k, v]) => {
                        return { name: `${name}[${k}]`, value: v + '' };
                    })
                );
            } else if (resolvedExplode) {
                objects.push(
                    ...Object.entries(value).map(([k, v]) => {
                        return { name: k, value: v + '' };
                    })
                );
            } else {
                objects.push({
                    name,
                    value: objectJoin(value),
                });
            }
        }
    } else if (location === 'path' || location === 'header') {
        const separator = getSeparator(resolvedStyle);

        if (Array.isArray(value)) {
            objects.push({
                name,
                value:
                    prefix + paramId + value.join(resolvedExplode ? separator + paramId : ','),
            });
        } else if (value && typeof value === 'object') {
            if (resolvedExplode) {
                objects.push({
                    name,
                    value: prefix + objectJoin(value, '=', separator),
                });
            } else {
                objects.push({
                    name,
                    value: prefix + paramId + objectJoin(value),
                });
            }
        }
    }

    return objects;
};

const formatSamples = function (sample: Record<string, any>): HarParameterObject[] {
    const params: HarParameterObject[] = [];

    Object.keys(sample).map((key) => {
        if (Array.isArray(sample[key])) {
            sample[key].forEach((entry: any) => {
                params.push({
                    name: `${key}[]`,
                    value: entry,
                });
            });
        } else if (Object.prototype.toString.call(sample[key]) === '[object Object]') {
            Object.keys(sample[key]).map((k) => {
                if (Array.isArray(sample[key][k])) {
                    sample[key][k].forEach((entry: any) => {
                        params.push({
                            name: `${key}[${k}][]`,
                            value: entry,
                        });
                    });
                } else {
                    params.push({
                        name: key + '[' + k + ']',
                        value: sample[key][k],
                    });
                }
            });
        } else {
            params.push({
                name: key,
                value: sample[key],
            });
        }
    });

    return params;
};

/**
 * Get the payload definition for the given endpoint (path + method)
 */
const getPayloads = function (openApi: any, path: string, method: string): HarPostData[] {
    if (typeof openApi.paths[path][method].parameters !== 'undefined') {
        for (let i in openApi.paths[path][method].parameters) {
            const param = openApi.paths[path][method].parameters[i];
            if (
                typeof param.in !== 'undefined' &&
                param.in.toLowerCase() === 'body' &&
                typeof param.schema !== 'undefined'
            ) {
                try {
                    const sample = _sample(
                        param.schema,
                        { skipReadOnly: true },
                        openApi
                    );
                    return [
                        {
                            mimeType: 'application/json',
                            text: JSON.stringify(sample),
                        },
                    ];
                } catch (err) {
                    console.log(err);
                    return [];
                }
            }
        }
    }

    if (
        openApi.paths[path][method].requestBody &&
        openApi.paths[path][method].requestBody['$ref']
    ) {
        openApi.paths[path][method].requestBody = resolveRef(
            openApi,
            openApi.paths[path][method].requestBody['$ref']
        );
    }

    const payloads: HarPostData[] = [];
    if (
        openApi.paths[path][method].requestBody &&
        openApi.paths[path][method].requestBody.content
    ) {
        [
            'application/json',
            'application/x-www-form-urlencoded',
            'multipart/form-data',
        ].forEach((type) => {
            const content = openApi.paths[path][method].requestBody.content[type];
            if (content && content.schema) {
                const sample = _sample(
                    content.schema,
                    { skipReadOnly: true },
                    openApi
                );
                if (type === 'application/json') {
                    payloads.push({
                        mimeType: type,
                        text: JSON.stringify(sample),
                    });
                } else if (type === 'multipart/form-data') {
                    if (sample !== undefined && sample !== null) {
                        const params: HarParameterObject[] = [];
                        Object.keys(sample).forEach((key) => {
                            let value = (sample as any)[key];
                            if (typeof (sample as any)[key] !== 'string') {
                                value = JSON.stringify((sample as any)[key]);
                            }
                            params.push({ name: key, value: value });
                        });
                        payloads.push({
                            mimeType: type,
                            params: params,
                        });
                    }
                } else if (type == 'application/x-www-form-urlencoded') {
                    if (sample === undefined || sample === null) return;

                    const params = formatSamples(sample);

                    payloads.push({
                        mimeType: 'application/x-www-form-urlencoded',
                        params: params,
                        text: Object.keys(params)
                            .map((key) => key + '=' + (sample as any)[key])
                            .join('&'),
                    });
                }
            }
        });
    }
    return payloads;
};

/**
 * Gets the base URL constructed from the given openApi.
 */
const getBaseUrl = function (openApi: any, path: string, method: string): string {
    if (openApi.paths[path][method].servers)
        return openApi.paths[path][method].servers[0].url;
    if (openApi.paths[path].servers) return openApi.paths[path].servers[0].url;
    if (openApi.servers) return openApi.servers[0].url;

    let baseUrl = '';
    if (typeof openApi.schemes !== 'undefined') {
        baseUrl += openApi.schemes[0];
    } else {
        baseUrl += 'http';
    }

    if (openApi.basePath === '/') {
        baseUrl += '://' + openApi.host;
    } else {
        baseUrl += '://' + openApi.host + openApi.basePath;
    }

    return baseUrl;
};

/**
 * Gets an object describing the parameters (header or query) in a given OpenAPI method
 */
const getParameterValues = function (
    openApi: any,
    param: any,
    location: string,
    values?: Record<string, any>
): HarParameterObject[] {
    let value =
        'SOME_' + (param.type || param.schema.type).toUpperCase() + '_VALUE';
    if (location === 'path') {
        // then default to the original place holder value (e.b. '{id}')
        value = `{${param.name}}`;
    }

    if (values && typeof values[param.name] !== 'undefined') {
        value = values[param.name];
    } else if (typeof param.example !== 'undefined') {
        value = param.example;
    } else if (typeof param.examples !== 'undefined') {
        let firstExample = Object.values(param.examples)[0];
        if (
            typeof (firstExample as any)['$ref'] === 'string' &&
            /^#/.test((firstExample as any)['$ref'])
        ) {
            firstExample = resolveRef(openApi, (firstExample as any)['$ref']);
        }
        value = (firstExample as any).value;
    } else if (
        typeof param.schema !== 'undefined' &&
        typeof param.schema.example !== 'undefined'
    ) {
        value = param.schema.example;
    } else if (typeof param.default !== 'undefined') {
        value = param.default;
    }

    return createHarParameterObjects(param, value);
};

/**
 * Parse parameter object into query string objects
 */
const parseParametersToQuery = function (
    openApi: any,
    parameters: any[],
    location: string,
    values?: Record<string, any>
): Record<string, HarParameterObject[]> {
    const queryStrings: Record<string, HarParameterObject[]> = {};

    for (let i in parameters) {
        let param = parameters[i];
        if (typeof param['$ref'] === 'string' && /^#/.test(param['$ref'])) {
            param = resolveRef(openApi, param['$ref']);
        }
        if (typeof param.schema !== 'undefined') {
            if (
                typeof param.schema['$ref'] === 'string' &&
                /^#/.test(param.schema['$ref'])
            ) {
                param.schema = resolveRef(openApi, param.schema['$ref']);
                if (typeof param.schema.type === 'undefined') {
                    // many schemas don't have an explicit type
                    param.schema.type = 'object';
                }
            }
        }
        if (
            typeof param.in !== 'undefined' &&
            param.in.toLowerCase() === location
        ) {
            // param.name is a safe key, because the spec defines
            // that name MUST be unique
            queryStrings[param.name] = getParameterValues(
                openApi,
                param,
                location,
                values
            );
        }
    }

    return queryStrings;
};

/**
 * Examines all of the parameters in the specified path and operation looking
 * for those of the specific `location` specified
 */
const getParameterCollectionIn = function (
    openApi: any,
    path: string,
    method: string,
    location: string,
    values?: Record<string, any>
): HarParameterObject[] {
    // Set the optional parameter if it's not provided
    if (typeof values === 'undefined') {
        values = {};
    }

    let pathParameters: Record<string, HarParameterObject[]> = {};
    let operationParameters: Record<string, HarParameterObject[]> = {};

    // First get any parameters from the path
    if (typeof openApi.paths[path].parameters !== 'undefined') {
        pathParameters = parseParametersToQuery(
            openApi,
            openApi.paths[path].parameters,
            location,
            values
        );
    }

    if (typeof openApi.paths[path][method].parameters !== 'undefined') {
        operationParameters = parseParametersToQuery(
            openApi,
            openApi.paths[path][method].parameters,
            location,
            values
        );
    }

    // Merge parameters, with method overriding path
    const queryStrings = Object.assign(pathParameters, operationParameters);

    // Convert the list of lists in Object.values(queryStrings) into a list
    return Object.values(queryStrings).flatMap((entry) => entry);
};

/**
 * Get array of objects describing the query parameters for a path and method pair
 */
const getQueryStrings = function (
    openApi: any,
    path: string,
    method: string,
    values?: Record<string, any>
): HarParameterObject[] {
    return getParameterCollectionIn(openApi, path, method, 'query', values);
};

/**
 * Return the path with the parameters example values used if specified.
 */
const getFullPath = function (openApi: any, path: string, method: string): string {
    let fullPath = path;

    const pathParameters = getParameterCollectionIn(
        openApi,
        path,
        method,
        'path'
    );
    pathParameters.forEach(({ name, value }) => {
        fullPath = fullPath.replace('{' + name + '}', value);
    });

    return fullPath;
};

/**
 * Get an array of objects providing sample values for cookies
 */
const getCookies = function (openApi: any, path: string, method: string): HarParameterObject[] {
    return getParameterCollectionIn(openApi, path, method, 'cookie');
};

/**
 * Get an array of objects describing the header for a path and method pair
 */
const getHeadersArray = function (openApi: any, path: string, method: string): HarParameterObject[] {
    const headers: HarParameterObject[] = [];
    const pathObj = openApi.paths[path][method];

    // 'accept' header:
    if (typeof pathObj.consumes !== 'undefined') {
        for (let i in pathObj.consumes) {
            const type = pathObj.consumes[i];
            headers.push({
                name: 'accept',
                value: type,
            });
        }
    }

    // headers defined in path object:
    headers.push(...getParameterCollectionIn(openApi, path, method, 'header'));

    // security:
    let basicAuthDef: string | undefined;
    let apiKeyAuthDef: any;
    let oauthDef: string | undefined;
    if (typeof pathObj.security !== 'undefined') {
        for (var l in pathObj.security) {
            const secScheme = Object.keys(pathObj.security[l])[0];
            const secDefinition = openApi.securityDefinitions
                ? openApi.securityDefinitions[secScheme]
                : openApi.components.securitySchemes[secScheme];
            const authType = secDefinition.type.toLowerCase();
            let authScheme = null;

            if (authType !== 'apikey' && secDefinition.scheme != null) {
                authScheme = secDefinition.scheme.toLowerCase();
            }

            switch (authType) {
                case 'basic':
                    basicAuthDef = secScheme;
                    break;
                case 'apikey':
                    if (secDefinition.in === 'header') {
                        apiKeyAuthDef = secDefinition;
                    }
                    break;
                case 'oauth2':
                    oauthDef = secScheme;
                    break;
                case 'http':
                    switch (authScheme) {
                        case 'bearer':
                            oauthDef = secScheme;
                            break;
                        case 'basic':
                            basicAuthDef = secScheme;
                            break;
                    }
                    break;
            }
        }
    } else if (typeof openApi.security !== 'undefined') {
        // Need to check OAS 3.0 spec about type http and scheme
        for (let m in openApi.security) {
            const secScheme = Object.keys(openApi.security[m])[0];
            const secDefinition = openApi.components.securitySchemes[secScheme];
            const authType = secDefinition.type.toLowerCase();
            let authScheme = null;

            if (authType !== 'apikey' && authType !== 'oauth2') {
                authScheme = secDefinition.scheme.toLowerCase();
            }

            switch (authType) {
                case 'http':
                    switch (authScheme) {
                        case 'bearer':
                            oauthDef = secScheme;
                            break;
                        case 'basic':
                            basicAuthDef = secScheme;
                            break;
                    }
                    break;
                case 'basic':
                    basicAuthDef = secScheme;
                    break;
                case 'apikey':
                    if (secDefinition.in === 'header') {
                        apiKeyAuthDef = secDefinition;
                    }
                    break;
                case 'oauth2':
                    oauthDef = secScheme;
                    break;
            }
        }
    }

    if (basicAuthDef) {
        headers.push({
            name: 'Authorization',
            value: 'Basic ' + 'REPLACE_BASIC_AUTH',
        });
    } else if (apiKeyAuthDef) {
        headers.push({
            name: apiKeyAuthDef.name,
            value: 'REPLACE_KEY_VALUE',
        });
    } else if (oauthDef) {
        headers.push({
            name: 'Authorization',
            value: 'Bearer ' + 'REPLACE_BEARER_TOKEN',
        });
    }

    return headers;
};

/**
 * Produces array of HAR files for given OpenAPI document
 */
const openApiToHarList = function (openApi: any): EndpointHarInfo[] {
    try {
        // iterate openApi and create har objects:
        const harList: EndpointHarInfo[] = [];
        for (let path in openApi.paths) {
            for (let method in openApi.paths[path]) {
                const url = getBaseUrl(openApi, path, method) + path;
                const hars = createHar(openApi, path, method);
                // need to push multiple here
                harList.push({
                    method: method.toUpperCase(),
                    url: url,
                    description:
                        openApi.paths[path][method].description ||
                        'No description available',
                    hars: hars,
                });
            }
        }

        return harList;
    } catch (e) {
        console.log(e);
        return [];
    }
};

/**
 * Returns the value referenced in the given reference string
 */
const resolveRef = function (openApi: any, ref: string): any {
    const parts = ref.split('/');

    if (parts.length <= 1) return {};

    const recursive = function (obj: any, index: number): any {
        if (index + 1 < parts.length) {
            let newCount = index + 1;
            return recursive(obj[parts[index]], newCount);
        } else {
            return obj[parts[index]];
        }
    };
    return recursive(openApi, 1);
};

export const getAll = openApiToHarList;
export const getEndpoint = createHar;
