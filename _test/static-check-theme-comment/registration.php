<?php
use Magento\Framework\Component\ComponentRegistrar;
ComponentRegistrar::register(ComponentRegistrar::MODULE, 'Acme_Other', __DIR__);
ComponentRegistrar::register(ComponentRegistrar::THEME, 'frontend/Acme/theme', __DIR__);
// Acme_Foo

