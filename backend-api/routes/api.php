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

    // ⭐ Urutan penting: "/visit/subordinates" harus didaftarin SEBELUM
    // "/visit/{visit}", biar kata "subordinates" gak ke-anggep sebagai
    // parameter {visit} (route matching Laravel itu top-down).
    Route::get('/visit/subordinates', [VisitController::class, 'subordinates']);

    Route::get('/visit', [VisitController::class, 'index']);
    Route::post('/visit', [VisitController::class, 'store']);

    // ⭐ "/visit-summaries" juga harus didaftarin sebelum "/visit/{visit}"
    // biar gak ke-anggep sebagai parameter {visit}.
    Route::get('/visit-summaries', [VisitController::class, 'summaries']);

    Route::get('/visit/{visit}', [VisitController::class, 'show']);
    Route::put('/visit/{visit}', [VisitController::class, 'update']);
    Route::delete('/visit/{visit}', [VisitController::class, 'destroy']);

    Route::post('/visit/{visit}/start', [VisitController::class, 'start']);
    Route::post('/visit/{visit}/finish', [VisitController::class, 'finish']);
    Route::post('/visit/{visit}/report', [VisitController::class, 'report']);
});
