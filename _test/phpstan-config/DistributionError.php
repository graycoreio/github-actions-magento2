<?php

declare(strict_types=1);

namespace Graycore\PHPStanConfig;

final class DistributionError
{
    public function value(): int
    {
        return 'selected only by phpstan.dist.neon';
    }
}
