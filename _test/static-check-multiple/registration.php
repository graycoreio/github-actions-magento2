<?php
use Magento\Framework\Component\ComponentRegistrar;
ComponentRegistrar::register(
    ComponentRegistrar::MODULE,
    'Fixture_First',
    __DIR__ . '/First'
);
\Magento\Framework\Component\ComponentRegistrar::register(
    \Magento\Framework\Component\ComponentRegistrar::MODULE,
    'Fixture_Second',
    __DIR__ . '/Second'
);
ComponentRegistrar::register(ComponentRegistrar::THEME, 'frontend/Fixture/theme', __DIR__);
