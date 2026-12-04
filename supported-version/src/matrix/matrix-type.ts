export interface ServiceConfig {
    image: string;
    env?: Record<string, string>;
    ports?: string[];
    options?: string;
    volumes?: string[];
}

export interface Services {
    [serviceName: string]: ServiceConfig;
}

export interface PackageMatrixVersion {
    magento: string,
    version: string,
    php: string | number,
    composer: string | number,
    mysql: string,
    mariadb: string,
    elasticsearch: string,
    opensearch: string,
    rabbitmq: string,
    redis: string,
    varnish: string,
    valkey: string,
    nginx: string,
    os: string,
    release: string,
    eol: string,
    repository?: string,
    services?: Services
}

export interface GithubActionsMatrix {
    magento: string[],
    include: PackageMatrixVersion[]
} 