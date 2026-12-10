"""Nhóm 13: chạy test API khai báo trong Excel. Python 3, openpyxl, requests, Tkinter."""

import argparse
from dataclasses import dataclass, field
from datetime import datetime
import json
import os
from pathlib import Path
import queue
import re
import threading
import time
from urllib.parse import urlsplit
from uuid import uuid4

import requests
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter


API_SHEET = 'API Automation'
VAR_SHEET = 'Variables'
MANUAL_SHEET = 'Test cases'
MACRO = re.compile(r'\{\{\s*([\w:.-]+)\s*\}\}')
METHODS = {'GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'}
OPERATIONS = {'eq', 'contains', 'type', 'length', 'null', 'match', 'array_has', 'array_all', 'array_absent', 'array_count'}
YES = {'yes', 'true', '1', 'có', 'y'}
NO = {'no', 'false', '0', 'không', 'n'}


@dataclass(frozen=True)
class Case:
    uid: str
    code: str
    title: str
    group: str
    enabled: bool = False
    method: str = ''
    path: str = ''
    mode: str = ''
    body: object = None
    statuses: tuple = ()
    checks: tuple = ()
    capture: dict = field(default_factory=dict)
    headers: dict = field(default_factory=dict)
    timeout: float = 12
    source: str = ''


@dataclass
class Result:
    case: Case
    status: str
    http: int | None = None
    duration: float | None = None
    detail: str = ''


def now():
    return datetime.now().astimezone()


def rows_at(sheet, header_row):
    rows = sheet.iter_rows(min_row=header_row, values_only=True)
    headers = [str(value or '').strip() for value in next(rows, ())]
    if not any(headers):
        raise ValueError(f'{sheet.title} thiếu tiêu đề dòng {header_row}.')
    for number, row in enumerate(rows, header_row + 1):
        if any(value is not None and value != '' for value in row):
            yield number, dict(zip(headers, row))


def cell(row, key, default=''):
    value = row.get(key)
    return default if value is None else str(value).strip()


def json_cell(row, key, default, kind=None):
    raw = cell(row, key)
    value = json.loads(raw) if raw else default
    if kind is not None and not isinstance(value, kind):
        raise ValueError(f'{key} phải là {"mảng JSON" if kind is list else "đối tượng JSON"}.')
    return value


def read_workbook(path):
    path = Path(path)
    book = load_workbook(path, read_only=True, data_only=True)
    cases, variables = [], {}
    try:
        if VAR_SHEET in book:
            for row_num, row in rows_at(book[VAR_SHEET], 1):
                key = cell(row, 'Variable')
                if not re.fullmatch(r'[A-Za-z_]\w*', key) or key in variables:
                    raise ValueError(f'{VAR_SHEET} dòng {row_num}: tên biến trống, sai hoặc bị trùng.')
                variables[key] = row.get('Value')
        if API_SHEET in book:
            for row_num, row in rows_at(book[API_SHEET], 1):
                try:
                    enabled = cell(row, 'Enabled', 'yes').lower()
                    if enabled not in YES | NO:
                        raise ValueError('Enabled phải là yes hoặc no.')
                    code, method, route = cell(row, 'Case ID'), cell(row, 'Method').upper(), cell(row, 'Path')
                    if not code or method not in METHODS or not route.startswith('/') or route.startswith('//'):
                        raise ValueError('Cần Case ID, phương thức HTTP và Path bắt đầu bằng một dấu /.')
                    codes = tuple(int(part.strip()) for part in re.split('[,;]', cell(row, 'Expected HTTP')))
                    if not all(100 <= number <= 599 for number in codes):
                        raise ValueError('Expected HTTP phải trong khoảng 100–599.')
                    mode = cell(row, 'Body mode', 'none').lower()
                    if mode not in {'none', 'json', 'form', 'multipart', 'raw'}:
                        raise ValueError('Body mode phải là none, json, form, multipart hoặc raw.')
                    body = cell(row, 'Body') if mode == 'raw' else (json_cell(row, 'Body', None) if mode != 'none' else None)
                    if mode in {'form', 'multipart'} and not isinstance(body, dict):
                        raise ValueError('Body của form hoặc multipart phải là đối tượng JSON.')
                    checks = json_cell(row, 'Assertions JSON', [], list)
                    for check in checks:
                        if not isinstance(check, dict) or check.get('op') not in OPERATIONS:
                            raise ValueError('Assertions JSON có phép so sánh không hợp lệ.')
                    timeout = float(cell(row, 'Timeout s', '12'))
                    if not 1 <= timeout <= 120:
                        raise ValueError('Timeout s phải từ 1 đến 120.')
                    cases.append(Case(f'API-{row_num}', code, cell(row, 'Title', code), cell(row, 'Group', 'API'),
                                      enabled in YES, method, route, mode, body, codes, tuple(checks),
                                      json_cell(row, 'Capture JSON', {}, dict), json_cell(row, 'Headers JSON', {}, dict),
                                      timeout, f'{API_SHEET} · dòng {row_num}'))
                except (TypeError, ValueError) as error:
                    raise ValueError(f'{API_SHEET} dòng {row_num}: {error}') from error
        configured = {case.code for case in cases}
        if MANUAL_SHEET in book:
            for row_num, row in rows_at(book[MANUAL_SHEET], 4):
                code = cell(row, 'Mã ca')
                if code and code not in configured:
                    details = '\n'.join(part for part in [cell(row, 'Điều kiện trước'), cell(row, 'Các bước thực hiện'),
                                                           cell(row, 'Kết quả mong đợi')] if part)
                    cases.append(Case(f'MAN-{row_num}', code, cell(row, 'Tên ca kiểm thử', code), cell(row, 'Phân hệ', 'Thủ công'),
                                      body=details, source=f'{MANUAL_SHEET} · dòng {row_num}'))
        if not cases:
            raise ValueError(f'Không tìm thấy ca nào trong tab {API_SHEET} hoặc {MANUAL_SHEET}.')
    finally:
        book.close()
    return cases, variables


class MissingVariable(ValueError):
    pass


def expand(value, variables, stack=()):
    def read(name):
        if name.startswith('upper:'):
            return str(read(name[6:])).upper()
        if name.startswith('env:'):
            item = os.environ.get(name[4:])
            if item is None:
                raise MissingVariable(f'Chưa đặt biến môi trường {name[4:]}.')
            return item
        if name in stack:
            raise ValueError(f'Biến {name} tham chiếu vòng lặp.')
        if name not in variables or variables[name] is None:
            raise MissingVariable(f'Thiếu biến {name}. Chạy bước chuẩn bị trước.')
        return expand(variables[name], variables, (*stack, name))

    if isinstance(value, dict):
        return {key: expand(item, variables, stack) for key, item in value.items()}
    if isinstance(value, list):
        return [expand(item, variables, stack) for item in value]
    if not isinstance(value, str):
        return value
    full = MACRO.fullmatch(value)
    if full:
        return read(full.group(1))
    return MACRO.sub(lambda match: str(read(match.group(1))), value)


def get_field(data, path):
    if path in {'', '$'}:
        return data
    if not isinstance(path, str) or not path.startswith('$'):
        raise ValueError('Đường dẫn JSON phải bắt đầu bằng $.')
    suffix = path[1:]
    pieces = re.findall(r'\.([\w-]+)|\[(\d+)\]', suffix)
    if ''.join(f'.{field}' if field else f'[{index}]' for field, index in pieces) != suffix:
        raise ValueError(f'Đường dẫn JSON không hợp lệ: {path}.')
    try:
        for key, index in pieces:
            data = data[key] if key else data[int(index)]
        return data
    except (KeyError, TypeError, IndexError) as error:
        raise ValueError(f'Phản hồi thiếu trường {path}.') from error


def equals(left, right):
    if isinstance(left, bool) or isinstance(right, bool):
        return type(left) is type(right) and left == right
    return left == right


def matching(items, filters):
    if not isinstance(items, list):
        raise ValueError('Trường cần đối chiếu phải là danh sách JSON.')
    return [item for item in items if isinstance(item, dict) and all(
        checked_field(item, key, value) for key, value in filters.items())]


def checked_field(item, key, expected):
    try:
        return equals(get_field(item, '$.' + key), expected)
    except ValueError:
        return False


def evaluate(check, response, payload):
    op, path = check['op'], check.get('path', '$')
    if 'header' in check:
        actual = response.headers.get(check['header'])
    elif op == 'null':
        try:
            actual = get_field(payload(), path)
        except ValueError:
            actual = None
    else:
        actual = get_field(payload(), path)
    expected = check.get('value')
    if op == 'eq':
        return equals(actual, expected)
    if op == 'contains':
        return isinstance(actual, (str, list, dict)) and expected in actual
    if op == 'type':
        kind = {'array': list, 'object': dict, 'number': (int, float), 'string': str, 'boolean': bool}.get(expected)
        return kind is not None and isinstance(actual, kind) and not (expected == 'number' and isinstance(actual, bool))
    if op == 'length':
        return isinstance(actual, (str, list, dict)) and len(actual) == expected
    if op == 'null':
        return actual is None
    if op == 'match':
        return isinstance(actual, str) and re.search(str(expected), actual) is not None
    if op == 'array_absent':
        return isinstance(actual, list) and all(isinstance(item, dict) and all(key not in item for key in expected) for item in actual)
    selected = matching(actual, check.get('where', {}))
    if op == 'array_count':
        return len(selected) == expected
    if op == 'array_all':
        return len(selected) == len(actual)
    return bool(selected)


def verify_base(base):
    base = base.strip().rstrip('/')
    parsed = urlsplit(base)
    if (parsed.scheme not in {'http', 'https'} or parsed.hostname not in {'localhost', '127.0.0.1', '::1'}
            or parsed.username is not None or parsed.query or parsed.fragment):
        raise ValueError('Nhập Base URL local hợp lệ, ví dụ http://localhost:18087/api/v1.')
    return base


def capture_values(specs, payload):
    values = {}
    for name, spec in specs.items():
        if not re.fullmatch(r'[A-Za-z_]\w*', name):
            raise ValueError(f'Tên biến capture không hợp lệ: {name}.')
        if isinstance(spec, str):
            value = get_field(payload(), spec)
        else:
            selected = matching(get_field(payload(), spec['path']), spec['where'])
            if not selected:
                raise ValueError(f'Không tìm thấy bản ghi để lưu biến {name}.')
            value = get_field(selected[0], '$.' + spec['field'])
        values[name] = value
    return values


def send(session, case, base, variables, workbook_dir):
    route = str(expand(case.path, variables))
    if not route.startswith('/') or route.startswith('//') or '\\' in route or '#' in route:
        raise ValueError('Đường dẫn request sau khi thay biến không hợp lệ.')
    options = {'headers': expand(case.headers, variables), 'timeout': (min(case.timeout, 5), case.timeout), 'allow_redirects': False}
    body = expand(case.body, variables)
    if case.mode == 'json':
        options['json'] = body
    elif case.mode in {'form', 'raw'}:
        options['data'] = body
    elif case.mode == 'multipart':
        parts = {}
        for name, value in body.items():
            if isinstance(value, dict) and 'file' in value:
                path = (workbook_dir / value['file']).resolve()
                if not path.is_relative_to(workbook_dir) or not path.is_file():
                    raise ValueError(f'File multipart của trường {name} không có trong thư mục Excel.')
                if path.stat().st_size > 100 * 1024 * 1024:
                    raise ValueError(f'File multipart của trường {name} vượt 100 MiB.')
                parts[name] = (path.name, path.read_bytes(), value.get('type', 'application/octet-stream'))
            else:
                parts[name] = (None, str(value))
        options['files'] = parts
    return session.request(case.method, base + route, **options)


def run_cases(cases, variables, base, workbook_dir, stop, emit, on_result):
    runtime = dict(variables)
    runtime['run'] = uuid4().hex[:12]
    runtime['uuid'] = uuid4().hex
    results = []
    with requests.Session() as session:
        session.trust_env = False
        for case in cases:
            if stop.is_set():
                break
            emit(f'▶ {case.code} · {case.title}\n  {case.method} {case.path} · {case.source}')
            start = time.monotonic()
            http = None
            try:
                response = send(session, case, base, runtime, workbook_dir)
                http = response.status_code
                emit(f'  HTTP {http} · mong đợi {", ".join(map(str, case.statuses))}')
                if http not in case.statuses:
                    error_code = ''
                    try:
                        body = response.json()
                        if isinstance(body, dict) and re.fullmatch(r'[A-Z_]{3,70}', str(body.get('code', ''))):
                            error_code = f' ({body["code"]})'
                    except ValueError:
                        pass
                    raise AssertionError(f'HTTP {http}{error_code} khác kỳ vọng {case.statuses}.')

                def payload():
                    if not response.content:
                        return None
                    try:
                        return response.json()
                    except ValueError as error:
                        raise AssertionError('Phản hồi cần kiểm tra không phải JSON hợp lệ.') from error

                issues = []
                for index, spec in enumerate(case.checks, 1):
                    check = expand(spec, runtime)
                    target = check.get('header') or check.get('path', '$')
                    description = f'Điều kiện {index} · {target} · {check["op"]}'
                    try:
                        valid = evaluate(check, response, payload)
                    except ValueError as error:
                        valid = False
                        description += f' · {error}'
                    emit(f'  {"✓" if valid else "✗"} {description}')
                    if not valid:
                        issues.append(description)
                if issues:
                    raise AssertionError('Không đạt: ' + '; '.join(issues))
                saved = capture_values(expand(case.capture, runtime), payload)
                if saved:
                    runtime.update(saved)
                    emit('  Đã lưu biến: ' + ', '.join(saved))
                status, detail = 'Pass', f'HTTP {http} đúng kỳ vọng, {len(case.checks)} điều kiện phản hồi đạt.'
            except MissingVariable as error:
                status, detail = 'Blocked', str(error)
            except requests.RequestException as error:
                status, detail = 'Blocked', f'Lỗi kết nối hoặc hết thời gian chờ ({type(error).__name__}).'
            except (AssertionError, ValueError, TypeError, KeyError, OSError, re.error) as error:
                status, detail = 'Fail', str(error)
            result = Result(case, status, http, round((time.monotonic() - start) * 1000, 1), detail)
            emit(f'  {status.upper()} · {result.duration:.0f} ms · {detail}\n')
            results.append(result)
            on_result(result)
    return results


def save_report(path, results, source, base):
    book = Workbook()
    ws = book.active
    ws.title = 'Kết quả API'
    ws.append(['Mã ca', 'Tên ca', 'Phân hệ', 'Phương thức', 'Đường dẫn', 'HTTP mong đợi', 'HTTP thực tế', 'Kết quả', 'Thời gian (ms)', 'Chi tiết', 'Dòng Excel'])
    for result in results:
        c = result.case
        ws.append([c.code, c.title, c.group, c.method, c.path, ', '.join(map(str, c.statuses)), result.http,
                   result.status, result.duration, result.detail, c.source])
    palette = {'Pass': 'DCF5E7', 'Fail': 'FCE3E3', 'Blocked': 'FFF0CE'}
    for row in ws:
        for value in row:
            value.alignment = Alignment(vertical='center', wrap_text=True)
            if value.data_type == 'f':
                value.data_type = 's'
        row[7].fill = PatternFill('solid', fgColor=palette.get(row[7].value, '112641'))
        ws.row_dimensions[row[0].row].height = 30
    for value in ws[1]:
        value.fill = PatternFill('solid', fgColor='112641')
        value.font = Font(color='FFFFFF', bold=True)
    for i, width in enumerate([15, 44, 28, 14, 42, 18, 16, 13, 17, 64, 26], 1):
        ws.column_dimensions[get_column_letter(i)].width = width
    ws.freeze_panes = 'C2'
    ws.auto_filter.ref = ws.dimensions
    info = book.create_sheet('Lượt chạy')
    info.append(['Excel nguồn', Path(source).name])
    info.append(['Base URL', base])
    info.append(['Thời điểm xuất', now().isoformat(timespec='seconds')])
    book.save(path)


def summary(results):
    return ' · '.join(f'{name} {sum(result.status == name for result in results)}' for name in ('Pass', 'Fail', 'Blocked'))


def gui(initial_file=None):
    import tkinter as tk
    from tkinter import filedialog, messagebox, ttk

    root = tk.Tk()
    root.title('Nhóm 13 | Kiểm thử API từ Excel')
    root.geometry('1190x770')
    root.minsize(920, 620)
    style = ttk.Style(root)
    style.theme_use('clam')
    style.configure('Title.TLabel', background='#112641', foreground='white', font=('Segoe UI', 17, 'bold'), padding=13)
    style.configure('Treeview', rowheight=25, font=('Segoe UI', 9))
    style.configure('TButton', padding=(8, 5))
    ttk.Label(root, text='NHÓM 13  /  KIỂM THỬ API TỪ EXCEL', style='Title.TLabel').pack(fill='x')

    cases, variables, results = [], {}, []
    selected_file = None
    executed_base = None
    running = False
    stop = threading.Event()
    events = queue.Queue()
    path_var = tk.StringVar(value='Chưa nhập workbook')
    base_var = tk.StringVar(value='http://localhost:18087/api/v1')
    query_var = tk.StringVar()
    scope_var = tk.StringVar(value='Tất cả')
    stats = tk.StringVar(value='Nhập Excel để bắt đầu.')

    top = ttk.Frame(root, padding=(12, 8))
    top.pack(fill='x')
    top.columnconfigure(1, weight=1)
    ttk.Label(top, text='Workbook').grid(row=0, column=0, sticky='w', padx=(0, 8))
    ttk.Entry(top, textvariable=path_var, state='readonly').grid(row=0, column=1, sticky='ew', padx=(0, 8))
    ttk.Label(top, text='Base URL').grid(row=1, column=0, sticky='w', pady=5)
    base_entry = ttk.Entry(top, textvariable=base_var)
    base_entry.grid(row=1, column=1, sticky='ew', padx=(0, 8), pady=5)

    filters = ttk.Frame(root, padding=(12, 0, 12, 6))
    filters.pack(fill='x')
    ttk.Label(filters, text='Tìm ca').pack(side='left')
    ttk.Entry(filters, textvariable=query_var, width=31).pack(side='left', padx=6)
    ttk.Combobox(filters, textvariable=scope_var, state='readonly', width=16,
                 values=('Tất cả', 'API tự động', 'Bước hỗ trợ', 'Thủ công')).pack(side='left', padx=6)
    ttk.Label(filters, textvariable=stats).pack(side='right')

    panes = ttk.Panedwindow(root, orient='vertical')
    panes.pack(fill='both', expand=True, padx=12)
    table_frame = ttk.Frame(panes)
    output_frame = ttk.Frame(panes)
    panes.add(table_frame, weight=3)
    panes.add(output_frame, weight=2)
    columns = ('code', 'title', 'group', 'method', 'expected', 'status')
    grid = ttk.Treeview(table_frame, columns=columns, show='headings', selectmode='extended')
    for column, label, width in zip(columns, ['Mã ca', 'Tên ca', 'Phân hệ', 'HTTP', 'Mong đợi', 'Trạng thái'], [123, 355, 244, 70, 80, 115]):
        grid.heading(column, text=label)
        grid.column(column, width=width, minwidth=62, anchor='w', stretch=column in {'title', 'group'})
    grid.tag_configure('Pass', background='#dff5e8')
    grid.tag_configure('Fail', background='#fce4e4')
    grid.tag_configure('Blocked', background='#fff0cf')
    grid.tag_configure('manual', foreground='#53657a')
    scroller = ttk.Scrollbar(table_frame, orient='vertical', command=grid.yview)
    grid.configure(yscrollcommand=scroller.set)
    scroller.pack(side='right', fill='y')
    grid.pack(fill='both', expand=True)

    tabs = ttk.Notebook(output_frame)
    tabs.pack(fill='both', expand=True)
    log_frame, detail_frame = ttk.Frame(tabs), ttk.Frame(tabs)
    tabs.add(log_frame, text='Nhật ký chạy')
    tabs.add(detail_frame, text='Chi tiết ca')

    def text_widget(parent, mono=False):
        bar = ttk.Scrollbar(parent, orient='vertical')
        widget = tk.Text(parent, wrap='word', height=9, state='disabled', relief='flat', padx=8, pady=6,
                         font=('Consolas' if mono else 'Segoe UI', 10), background='#f5f8fb', foreground='#112641', yscrollcommand=bar.set)
        bar.configure(command=widget.yview)
        bar.pack(side='right', fill='y')
        widget.pack(fill='both', expand=True)
        return widget

    log_text = text_widget(log_frame, True)
    detail = text_widget(detail_frame)

    def show_text(widget, text, append=False):
        widget.configure(state='normal')
        if not append:
            widget.delete('1.0', 'end')
        widget.insert('end', text)
        widget.see('end' if append else '1.0')
        widget.configure(state='disabled')

    def add_log(text):
        show_text(log_text, f'[{now():%H:%M:%S}] {text}\n', append=True)

    def refresh(*_):
        prior = set(grid.selection())
        grid.delete(*grid.get_children())
        latest = {result.case.uid: result for result in results}
        search = query_var.get().strip().casefold()
        for case in cases:
            kind = 'Thủ công' if not case.method else 'Bước hỗ trợ' if case.group.startswith('Bước') else 'API tự động'
            if scope_var.get() not in ('Tất cả', kind) or search not in f'{case.code} {case.title} {case.group}'.casefold():
                continue
            result = latest.get(case.uid)
            status = result.status if result else 'Thủ công' if not case.method else 'Chưa chạy' if case.enabled else 'Đã tắt'
            grid.insert('', 'end', iid=case.uid, values=(case.code, case.title, case.group, case.method,
                        ', '.join(map(str, case.statuses)), status), tags=(result.status if result else 'manual' if not case.method else '',))
            if case.uid in prior:
                grid.selection_add(case.uid)
        count = sum(case.enabled and bool(case.method) for case in cases)
        stats.set(f'{count} bước tự động · {sum(not c.method for c in cases)} ca xem riêng' + (f' · {summary(results)}' if results else ''))

    def show_case(_event=None):
        selected = set(grid.selection())
        case = next((c for c in cases if c.uid in selected), None)
        if case is None:
            return
        if case.method:
            content = f'{case.code} · {case.title}\n{case.method} {case.path}\n{case.source}\n\nHTTP mong đợi: {case.statuses}\nKiểu body: {case.mode}\n\n'
            content += 'Điều kiện phản hồi\n' + json.dumps(case.checks, ensure_ascii=False, indent=2)
            if case.capture:
                content += '\n\nBiến lưu từ phản hồi\n' + ', '.join(case.capture)
        else:
            content = f'{case.code} · {case.title}\n{case.source}\n\n{case.body}'
        show_text(detail, content)

    def import_file(path=None):
        nonlocal selected_file, cases, variables, results
        if running:
            return
        path = path or filedialog.askopenfilename(filetypes=[('Excel workbook', '*.xlsx'), ('Excel có macro', '*.xlsm')])
        if not path:
            return
        try:
            loaded, new_variables = read_workbook(path)
        except Exception as error:
            messagebox.showerror('Không đọc được Excel', str(error))
            return
        selected_file = Path(path).resolve()
        cases, variables, results = loaded, new_variables, []
        path_var.set(str(selected_file))
        if variables.get('baseUrl'):
            base_var.set(str(variables['baseUrl']))
        refresh()
        add_log(f'Đã nhập {len(cases)} dòng từ {selected_file.name}.')
        if not any(case.method for case in cases):
            add_log(f'Workbook chỉ có mô tả ca. Thêm tab {API_SHEET} theo workbook mẫu để chạy API.')

    def open_excel():
        if selected_file:
            try:
                os.startfile(str(selected_file))
            except OSError as error:
                messagebox.showerror('Mở Excel', str(error))

    def start(only_selected=False):
        nonlocal running, results, executed_base
        if running or not selected_file:
            return
        selected = set(grid.selection())
        queue_cases = [c for c in cases if c.method and c.enabled and (not only_selected or c.uid in selected)]
        if not queue_cases:
            messagebox.showinfo('Chọn ca API', 'Chọn dòng API đang bật hoặc dùng Chạy toàn bộ API.')
            return
        try:
            base = verify_base(base_var.get())
        except ValueError as error:
            messagebox.showerror('Base URL', str(error))
            return
        running = True
        executed_base = base
        base_entry.state(['disabled'])
        results = []
        stop.clear()
        refresh()
        show_text(log_text, '')
        tabs.select(log_frame)
        add_log(f'Chạy {len(queue_cases)} bước theo thứ tự Excel tại {base}.')
        suite_vars, source_dir = dict(variables), selected_file.parent
        def worker():
            try:
                run_cases(queue_cases, suite_vars, base, source_dir, stop,
                          lambda text: events.put(('log', text)), lambda result: events.put(('result', result)))
            except Exception as error:
                events.put(('log', f'Lỗi lượt chạy ({type(error).__name__}).'))
            finally:
                events.put(('done', None))
        threading.Thread(target=worker, daemon=True).start()

    def poll():
        nonlocal running
        while True:
            try:
                kind, value = events.get_nowait()
            except queue.Empty:
                break
            if kind == 'log':
                add_log(value)
            elif kind == 'result':
                results.append(value)
                case = value.case
                if grid.exists(case.uid):
                    grid.set(case.uid, 'status', value.status)
                    grid.item(case.uid, tags=(value.status,))
                stats.set(summary(results))
            else:
                running = False
                base_entry.state(['!disabled'])
                add_log(('Đã dừng. ' if stop.is_set() else 'Hoàn thành. ') + summary(results))
                refresh()
        root.after(100, poll)

    def export(log_only=False):
        if log_only:
            text = log_text.get('1.0', 'end').strip()
            if not text:
                return
            target = filedialog.asksaveasfilename(defaultextension='.txt', initialfile='Nhom_13_Nhat_ky_API.txt', filetypes=[('Nhật ký', '*.txt')])
            if target:
                Path(target).write_text(text + '\n', encoding='utf-8-sig')
        elif results:
            target = filedialog.asksaveasfilename(defaultextension='.xlsx', initialfile='Nhom_13_Ket_qua_API.xlsx', filetypes=[('Excel', '*.xlsx')])
            if target:
                if Path(target).resolve() == selected_file:
                    messagebox.showerror('Chọn file kết quả khác', 'Hãy lưu kết quả sang một file Excel riêng.')
                    return
                try:
                    save_report(target, results, selected_file, executed_base)
                    add_log(f'Đã lưu kết quả tại {target}.')
                except OSError as error:
                    messagebox.showerror('Lưu kết quả', str(error))

    ttk.Button(top, text='Nhập Excel', command=import_file).grid(row=0, column=2, padx=3)
    ttk.Button(top, text='Mở Excel để sửa', command=open_excel).grid(row=0, column=3, padx=3)
    ttk.Button(top, text='Nhập lại sau khi sửa', command=lambda: import_file(selected_file)).grid(row=0, column=4, padx=3)
    actions = ttk.Frame(root, padding=10)
    actions.pack(fill='x')
    for label, command in [('Chạy toàn bộ API', start), ('Chạy ca đã chọn', lambda: start(True)),
                           ('Dừng sau request này', stop.set), ('Lưu nhật ký', lambda: export(True)), ('Xuất kết quả Excel', export)]:
        ttk.Button(actions, text=label, command=command).pack(side='left', padx=4)
    query_var.trace_add('write', refresh)
    scope_var.trace_add('write', refresh)
    grid.bind('<<TreeviewSelect>>', show_case)
    grid.bind('<Double-1>', lambda _: tabs.select(detail_frame))
    root.after(100, poll)
    if initial_file:
        root.after(200, lambda: import_file(initial_file))
    root.mainloop()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('workbook', nargs='?')
    parser.add_argument('--run', action='store_true', help='Chạy toàn bộ API qua dòng lệnh.')
    parser.add_argument('--base-url')
    parser.add_argument('--report')
    args = parser.parse_args()
    if not args.run:
        default = Path(__file__).with_name('Nhom_13_Test_Cases_Tu_Dong.xlsx')
        gui(args.workbook or (default if default.exists() else None))
        return 0
    if not args.workbook:
        parser.error('--run cần đường dẫn workbook.')
    path = Path(args.workbook).resolve()
    if args.report and Path(args.report).resolve() == path:
        parser.error('File báo cáo phải khác workbook nguồn.')
    cases, variables = read_workbook(path)
    base = verify_base(args.base_url or str(variables.get('baseUrl', '')))
    cases = [case for case in cases if case.method and case.enabled]
    if not cases:
        parser.error('Không có dòng API đang bật.')
    result = run_cases(cases, variables, base, path.parent, threading.Event(), print, lambda _: None)
    print(summary(result), flush=True)
    if args.report:
        save_report(args.report, result, path, base)
    return 0 if all(item.status == 'Pass' for item in result) else 1


if __name__ == '__main__':
    raise SystemExit(main())
