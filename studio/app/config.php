<?php
declare(strict_types=1);

function is_test(): bool
{
    return PHP_SAPI === 'cli-server' && getenv('STUDIO_MODE') === 'test';
}

function is_cli_test(): bool
{
    return PHP_SAPI === 'cli' && getenv('STUDIO_MODE') === 'test';
}

function app_dir(): string
{
    return __DIR__;
}

function config(string $key): mixed
{
    $test = is_test();
    return match ($key) {
        'origin' => $test ? 'http://localhost:' . test_port() : 'https://studio.ostmedbolle.dk',
        'rp_id' => $test ? 'localhost' : 'studio.ostmedbolle.dk',
        'cookie' => $test ? 'studio' : '__Host-studio',
        'secure' => !$test,
        'node' => node_path(),
        default => throw new InvalidArgumentException('config'),
    };
}

function test_port(): int
{
    $port = getenv('STUDIO_PORT');
    if ($port === false || $port === '') {
        return 8793;
    }
    if (!preg_match('/^[1-9][0-9]{0,4}$/D', $port) || (int) $port > 65535) {
        throw new RuntimeException('config');
    }
    return (int) $port;
}

function node_path(): string
{
    if (is_test() || PHP_SAPI === 'cli') {
        $node = getenv('STUDIO_NODE');
        if (is_string($node) && $node !== '') {
            return $node;
        }
        if (is_test()) {
            return 'node';
        }
    }
    return '/usr/bin/node';
}

function data_dir(): string
{
    if (is_test() || PHP_SAPI === 'cli') {
        $dir = getenv('STUDIO_DATA');
        if (is_string($dir) && $dir !== '') {
            $dir = rtrim($dir, '/');
            if ($dir === '' || $dir[0] !== '/') {
                throw new RuntimeException('data');
            }
            return $dir;
        }
        if (is_test()) {
            throw new RuntimeException('data');
        }
    }
    return dirname(app_dir()) . '/data/studio';
}

function now(): int
{
    $time = time();
    if (is_test() || is_cli_test()) {
        $offset = @file_get_contents(data_dir() . '/test-offset');
        if ($offset !== false) {
            $offset = trim($offset);
            if (!preg_match('/^-?[0-9]{1,10}$/D', $offset)) {
                throw new RuntimeException('test-offset');
            }
            $time += (int) $offset;
        }
    }
    return $time;
}
