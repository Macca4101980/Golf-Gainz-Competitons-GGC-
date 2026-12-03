"""Extract the supplied Swindle workbook for private, macro-free verification.
Usage: python scripts/extract-swindle-workbook.py INPUT.xlsm OUTSIDE_REPO.json
Requires openpyxl. No names, contacts or VBA are copied into the fixture.
"""
import datetime
import json
from pathlib import Path
import sys
import openpyxl

source, destination = map(Path, sys.argv[1:3])
repository = Path(__file__).resolve().parent.parent
if destination.resolve().is_relative_to(repository):
    raise SystemExit('Keep private spreadsheet fixtures outside the public repository.')
w = openpyxl.load_workbook(source, data_only=True)
front, back, total, blobs = [w[name] for name in ['Front nine', 'Back nine', 'Total', 'Blobs']]
columns = [j for j in range(4, front.max_column + 1) if isinstance(front.cell(3, j).value, (datetime.datetime, datetime.date))]
participant_rows = [i for i in range(4, front.max_row + 1) if isinstance(front.cell(i, 1).value, str) and front.cell(i, 1).value.strip()]
players = []
for index, i in enumerate(participant_rows, 1):
    events = []
    for week, j in enumerate(columns, 1):
        a, b = front.cell(i, j).value, back.cell(i, j).value
        if isinstance(a, (int, float)) or isinstance(b, (int, float)):
            events.append(dict(competitionId=f'week-{week:02}', front=a, back=b, overall=total.cell(i, j).value, blobs=blobs.cell(i, j-2).value))
    cached = {key + suffix: w[sheet].cell(i, col).value for key, sheet in [('front', 'Front nine'), ('back', 'Back nine'), ('overall', 'Total')] for suffix, col in [('Total', 2), ('Best8', 3)]}
    cached['blobTotal'] = blobs.cell(i, 23).value
    players.append(dict(playerId=f'golfer-{index:02}', events=events, cached=cached, blobEntries=[blobs.cell(i, j-2).value for j in columns]))
pence = lambda value: round(value * 100)
funds = {key: pence(blobs.cell(row, 23).value) for key, row in [('blobFinesPence', 51), ('subscriptionsPence', 52), ('joiningPence', 53), ('charityPence', 54), ('celebrationPence', 55), ('charityExpensePence', 56), ('prizeExpensePence', 57), ('remainingPence', 59)]}
funds['blobs'] = blobs.cell(49, 23).value
finance = [dict(competitionId=f'week-{week:02}', blobs=blobs.cell(49, j-2).value, players=blobs.cell(50, j-2).value, **{key: pence(blobs.cell(row, j-2).value) for key, row in [('blobFinesPence', 51), ('subscriptionsPence', 52), ('joiningPence', 53), ('charityPence', 54), ('celebrationPence', 55)]}) for week, j in enumerate(columns, 1)]
unnamed = sum(blobs.cell(i, j-2).value or 0 for i in range(4, 49) if i not in participant_rows for j in columns)
destination.parent.mkdir(parents=True, exist_ok=True)
destination.write_text(json.dumps(dict(source=source.name, note='Private anonymised extraction; macros are not executed. Historical rules differ from current Swindle defaults.', players=players, funds=funds, weekFinance=finance, unnamedBlobCount=unnamed), indent=2) + '\n')
print('Private verification fixture extracted; keep it outside the public repository.')
