<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** 自分で引いた町の水(docs/design/2026-12-08-town-water-design.md 5章) */
class ProfileWater extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['user_profile_id', 'x', 'y'];

    protected function casts(): array
    {
        return ['x' => 'integer', 'y' => 'integer'];
    }
}
