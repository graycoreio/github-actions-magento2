<?php

declare(strict_types=1);

namespace Graycore\BrokenDi\Model;

class Broken
{
    public function __construct(MissingImplementation $dependency)
    {
    }
}
