"""Data layout on the sharded cluster (used by generate.py when it is connected to mongos).

Horizontal fragmentation by campus, as in the Deliverable 1 design:
  - students, enrollments, requests are sharded on {campus, <student id>}
  - zone sharding pins every campus's key range to that campus's shard
  - courses, faculty_public, faculty_payroll stay unsharded on the primary shard (rsM, Main)

The collections are sharded while still empty, so MongoDB creates one chunk per zone range
straight away and the data is inserted directly on the right shard (no chunk migrations).
"""
from bson.min_key import MinKey
from bson.max_key import MaxKey
from bson.son import SON
from pymongo.errors import OperationFailure

import config as C

PRIMARY_SHARD = "rsM"
ZONES = {"M": ("rsM", "MAIN"), "L": ("rsL", "LAHORE"), "F": ("rsF", "FAISALABAD")}
# collection -> shard key (ordered)
SHARDED = {
    "students":    [("campus", 1), ("_id", 1)],
    "enrollments": [("campus", 1), ("sid", 1)],
    "requests":    [("campus", 1), ("sid", 1)],
}


def is_mongos(client):
    return client.admin.command("hello").get("msg") == "isdbgrid"


def setup(client, db_name=C.DB_NAME):
    admin = client.admin
    for shard, zone in ZONES.values():
        admin.command("addShardToZone", shard, zone=zone)

    try:
        admin.command("enableSharding", db_name, primaryShard=PRIMARY_SHARD)
    except OperationFailure:
        admin.command("enableSharding", db_name)
    primary = client.config.databases.find_one({"_id": db_name})["primary"]
    if primary != PRIMARY_SHARD:
        admin.command("movePrimary", db_name, to=PRIMARY_SHARD)

    for coll, key in SHARDED.items():
        ns = f"{db_name}.{coll}"
        k1, k2 = key[0][0], key[1][0]
        for campus, (_, zone) in ZONES.items():
            admin.command("updateZoneKeyRange", ns,
                          min=SON([(k1, campus), (k2, MinKey())]),
                          max=SON([(k1, campus), (k2, MaxKey())]),
                          zone=zone)
        admin.command("shardCollection", ns, key=SON(key))
    print(f"Sharding set up: primary shard {PRIMARY_SHARD}; sharded "
          + ", ".join(f"{c} on {{{', '.join(k for k, _ in key)}}}" for c, key in SHARDED.items()))
