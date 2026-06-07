import json
from services.data_service import get_race_state

try:
    result = get_race_state('Race_1', -1)
    
    # Check each part for non-serializable objects
    parts = ['race', 'timestamp', 'timestamp_idx', 'total_timestamps', 'metadata', 'course', 'boats', 'wind', 'available_races']
    
    for part in parts:
        try:
            json.dumps(result[part])
            print(f'{part}: OK')
        except TypeError as e:
            print(f'{part}: ERROR - {e}')
            print(f'  Type: {type(result[part])}')
            if isinstance(result[part], dict):
                for k, v in result[part].items():
                    try:
                        json.dumps(v)
                    except TypeError as e2:
                        print(f'    Key "{k}": {type(v).__name__} - {e2}')
            elif isinstance(result[part], list) and result[part]:
                try:
                    json.dumps(result[part][0])
                except TypeError as e2:
                    print(f'    Item[0]: {type(result[part][0]).__name__} - {e2}')
    
except Exception as e:
    print(f'ERROR: {type(e).__name__}: {e}')
    import traceback
    traceback.print_exc()
