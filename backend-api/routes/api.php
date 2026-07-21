<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\Api\VisitController;
use Illuminate\Support\Facades\Route;

// ================= AUTH (PUBLIK) =================
Route::post('/login', [AuthController::class, 'login']);

// ================= WAJIB LOGIN (SANCTUM TOKEN) =================
Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);

    Route::get('/users', [UserController::class, 'index']);

    // Route statis harus didaftarkan sebelum route dengan parameter {visit}.
    Route::get('/visit/subordinates', [VisitController::class, 'subordinates']);

    Route::get('/visit', [VisitController::class, 'index']);
    Route::post('/visit', [VisitController::class, 'store']);

    Route::get('/visit-summaries', [VisitController::class, 'summaries']);

    Route::get('/visit/{visit}', [VisitController::class, 'show']);
    Route::put('/visit/{visit}', [VisitController::class, 'update']);
    Route::delete('/visit/{visit}', [VisitController::class, 'destroy']);

    Route::post('/visit/{visit}/start', [VisitController::class, 'start']);
    Route::post('/visit/{visit}/finish', [VisitController::class, 'finish']);
    Route::post('/visit/{visit}/report', [VisitController::class, 'report']);
});
