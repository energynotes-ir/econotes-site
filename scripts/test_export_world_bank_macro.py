import unittest

from scripts.export_world_bank_macro import SERIES, fetch_series


class Response:
    def __init__(self, payload):
        self.payload = payload

    def raise_for_status(self):
        pass

    def json(self):
        return self.payload


class Session:
    def __init__(self, pages):
        self.pages = iter(pages)

    def get(self, *args, **kwargs):
        return Response(next(self.pages))


def row(year, value, code="NY_GDP_MKTP_CN"):
    return {"REF_AREA": "IRN", "INDICATOR": f"WB_WDI_{code}", "FREQ": "A", "TIME_PERIOD": year, "OBS_VALUE": value}


class WorldBankImportTests(unittest.TestCase):
    def test_income_and_ppp_series_are_part_of_the_catalog(self):
        self.assertEqual(SERIES["NY_GDP_PCAP_CD"][3], "income")
        self.assertEqual(SERIES["NY_GDP_PCAP_PP_KD"][3], "income")
        self.assertEqual(SERIES["PA_NUS_PPP"][3], "income")

    def test_per_capita_and_ppp_values_keep_source_scale(self):
        session = Session([{"count": 2, "value": [row("2024", "19699.219355", "NY_GDP_PCAP_PP_CD"), row("2023", "18000", "NY_GDP_PCAP_PP_CD")] }])
        self.assertEqual(fetch_series(session, "NY_GDP_PCAP_PP_CD"), [
            {"year": "2023", "value": 18000},
            {"year": "2024", "value": 19699.219355},
        ])

    def test_pagination_sorting_and_currency_conversion(self):
        session = Session([{"count": 2, "value": [row("2024", "3000000000000")]},
                           {"count": 2, "value": [row("2023", "2000000000000")]}])
        self.assertEqual(fetch_series(session, "NY_GDP_MKTP_CN"),
                         [{"year": "2023", "value": 2}, {"year": "2024", "value": 3}])

    def test_duplicate_or_wrong_frequency_is_rejected(self):
        duplicate = row("2024", "1")
        with self.assertRaises(ValueError):
            fetch_series(Session([{"count": 2, "value": [duplicate, duplicate]}]), "NY_GDP_MKTP_CN")
        with self.assertRaises(ValueError):
            fetch_series(Session([{"count": 1, "value": [{**duplicate, "FREQ": "M"}]}]), "NY_GDP_MKTP_CN")

    def test_nonfinite_observation_is_rejected(self):
        with self.assertRaises(ValueError):
            fetch_series(Session([{"count": 1, "value": [row("2024", "NaN")]}]), "NY_GDP_MKTP_CN")

    def test_source_provenance_codes_are_preserved(self):
        source_row = {**row("2024", "3000000000000"), "OBS_STATUS": "A", "OBS_CONF": "PU"}
        self.assertEqual(fetch_series(Session([{"count": 1, "value": [source_row]}]), "NY_GDP_MKTP_CN"), [{
            "year": "2024",
            "value": 3,
            "source_status": "A",
            "source_confidence": "PU",
        }])


if __name__ == "__main__":
    unittest.main()
