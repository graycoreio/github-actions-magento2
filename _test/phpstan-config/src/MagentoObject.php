<?php

declare(strict_types=1);

namespace Graycore\PHPStanConfig;

final class MagentoObject
{
    public function create(\Magento\Framework\DataObjectFactory $factory): \Magento\Framework\DataObject
    {
        return $factory->create();
    }
}
