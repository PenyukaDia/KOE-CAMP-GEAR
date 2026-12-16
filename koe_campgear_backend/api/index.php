<?php
require_once "../config/database.php";

sendResponse([
    "success"     => true,
    "app"         => "KOE CampGear API",
    "version"     => "1.0.0",
    "status"      => "Connected to MySQL XAMPP",
    "server_time" => date("Y-m-d H:i:s")
]);